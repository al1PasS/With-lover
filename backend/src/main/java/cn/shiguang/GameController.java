package cn.shiguang;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/games")
class GameController {
    private final GameService games;
    private final AccountRepository accounts;

    private final ChallengeService challenges;

    private final ExplorationService exploration;

    GameController(GameService games, AccountRepository accounts, ChallengeService challenges, ExplorationService exploration) {
        this.exploration = exploration;
        this.challenges = challenges;
        this.games = games;
        this.accounts = accounts;
    }

    record Letter(@NotNull @Positive Integer round, @NotNull @Pattern(regexp = "[01]{10}") String choices) {}
    record Move(@NotNull UUID id, @NotNull @Min(0) @Max(35) Integer turn, @NotNull @Min(0) @Max(15) Integer choice) {}

    private short player(Authentication auth) {
        return accounts.findByUsername(auth.getName())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED)).id;
    }

    private static <T> ResponseEntity<T> privateResponse(T body) {
        return ResponseEntity.ok().header("Cache-Control", "private, no-store").body(body);
    }

    @GetMapping
    ResponseEntity<GameService.Hall> hall(Authentication auth) {
        return privateResponse(games.hall(player(auth)));
    }

    @GetMapping("/camp/checkpoint")
    ResponseEntity<ExplorationService.Checkpoint> checkpoint(Authentication auth) {
        var saved = exploration.read(player(auth));
        return saved == null ? ResponseEntity.noContent().header("Cache-Control", "private, no-store").build() : privateResponse(saved);
    }

    @PutMapping("/camp/checkpoint")
    ResponseEntity<ExplorationService.Checkpoint> saveCheckpoint(Authentication auth,
            @Valid @RequestBody ExplorationService.Checkpoint body) {
        return privateResponse(exploration.save(player(auth), body));
    }

    @PostMapping("/letters")
    ResponseEntity<GameService.Hall> send(Authentication auth, @Valid @RequestBody Letter letter) {
        return privateResponse(games.send(player(auth), letter));
    }

    @PostMapping("/{game}/moves")
    ResponseEntity<GameService.Turn> play(Authentication auth, @PathVariable String game, @Valid @RequestBody Move move) {
        return privateResponse(games.play(player(auth), game, move));
    }

    record Replay(@NotNull UUID id, @NotNull @Size(min=1, max=1200) @Pattern(regexp="[0-8]+") String inputs) {}

    @PostMapping("/{game}/replay")
    ResponseEntity<GameService.Result> finish(Authentication auth, @PathVariable String game, @Valid @RequestBody Replay replay) {
        return privateResponse(games.finish(player(auth), game, replay));
    }

    record Challenge(@NotNull UUID id, UUID previousId, @NotBlank @Size(max=80) String answer,
                     @NotNull @Size(max=60) String hint, @NotBlank @Size(max=699052) String media) {}
    record Guess(@NotNull UUID id, @NotNull @Min(0) @Max(2) Integer turn, @NotBlank @Size(max=80) String text) {}
    record Media(String media) {}

    @PostMapping("/{game}/challenges")
    ResponseEntity<GameService.Hall> challenge(Authentication auth, @PathVariable String game, @Valid @RequestBody Challenge body) {
        short me = player(auth);
        challenges.create(me, game, body);
        return privateResponse(games.hall(me));
    }

    @PostMapping("/{game}/guesses")
    ResponseEntity<GameService.Hall> guess(Authentication auth, @PathVariable String game, @Valid @RequestBody Guess body) {
        short me = player(auth);
        challenges.guess(me, game, body);
        return privateResponse(games.hall(me));
    }

    @GetMapping("/{game}/challenges/{id}")
    ResponseEntity<Media> media(Authentication auth, @PathVariable String game, @PathVariable String id) {
        player(auth);
        return privateResponse(new Media(challenges.media(game, id)));
    }

    @DeleteMapping("/{game}/challenges/{id}")
    ResponseEntity<GameService.Hall> withdraw(Authentication auth, @PathVariable String game, @PathVariable String id) {
        short me = player(auth);
        challenges.withdraw(me, game, id);
        return privateResponse(games.hall(me));
    }
}
