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

    GameController(GameService games, AccountRepository accounts) {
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

    @PostMapping("/letters")
    ResponseEntity<GameService.Hall> send(Authentication auth, @Valid @RequestBody Letter letter) {
        return privateResponse(games.send(player(auth), letter));
    }

    @PostMapping("/{game}/moves")
    ResponseEntity<GameService.Turn> play(Authentication auth, @PathVariable String game, @Valid @RequestBody Move move) {
        return privateResponse(games.play(player(auth), game, move));
    }
}
