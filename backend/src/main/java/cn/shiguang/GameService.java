package cn.shiguang;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

@Service
class GameService {
    private final JdbcTemplate db;
    private final ActivityService activities;

    private final ChallengeService challenges;

    GameService(JdbcTemplate db, ActivityService activities, ChallengeService challenges) {
        this.challenges = challenges;
        this.db = db;
        this.activities = activities;
    }

    record Standing(String game, String name, boolean mine, Integer best, Integer last, int plays) {}
    record Reveal(int round, String mine, String theirs) {}
    record Mailbox(int round, String status, Reveal result) {}
    record Hall(List<Standing> standings, Mailbox mailbox, List<ChallengeService.View> challenges, List<String> drawWords) {}

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Hall hall(short me) {
        var standings = db.query("""
            SELECT g.game, a.nickname, a.id = ? mine, max(r.score) best, count(r.score) plays,
                   (array_agg(r.score ORDER BY r.updated_at DESC, r.id))[1] latest
            FROM accounts a CROSS JOIN (VALUES ('letters'), ('memory'), ('duel'), ('draw'), ('hum'),
                ('snake'), ('space'), ('camp'), ('highlow'), ('blackjack')) AS g(game)
            LEFT JOIN game_runs r ON r.player = a.id AND r.game = g.game AND r.score IS NOT NULL
            GROUP BY g.game, a.id ORDER BY g.game, best DESC NULLS LAST, a.id
            """, (rs, i) -> new Standing(rs.getString("game"), rs.getString("nickname"), rs.getBoolean("mine"),
                rs.getObject("best", Integer.class), rs.getObject("latest", Integer.class), rs.getInt("plays")), me);
        int round = currentRound();
        var pending = db.queryForList("SELECT player FROM game_runs WHERE letter_round = ?", Short.class, round);
        var result = db.query("""
            SELECT a.moves, b.moves FROM game_runs a JOIN game_runs b
              ON a.letter_round = b.letter_round AND a.player <> b.player
            WHERE a.letter_round = ? AND a.player = ?
            """, (rs, i) -> new Reveal(round - 1, rs.getString(1), rs.getString(2)), round - 1, me);
        String status = pending.isEmpty() ? "open" : pending.contains(me) ? "sent" : "received";
        return new Hall(standings, new Mailbox(round, status, result.isEmpty() ? null : result.getFirst()),
            challenges.list(me), ChallengeService.WORDS);
    }

    private int currentRound() {
        return db.queryForObject("SELECT coalesce(max(letter_round),0)+1 FROM game_runs WHERE score IS NOT NULL", Integer.class);
    }

    // Five answers followed by five predictions. Each player earns points for their own predictions.
    static int hits(String mine, String theirs) {
        int score = 0;
        for (int i = 0; i < 5; i++) if (mine.charAt(i + 5) == theirs.charAt(i)) score += 20;
        return score;
    }

    @Transactional
    public Hall send(short me, GameController.Letter letter) {
        // One shared mailbox for the two accounts. Serialize even the first two simultaneous submissions.
        db.queryForList("SELECT pg_advisory_xact_lock(18001)");
        int round = letter.round();
        var prior = db.queryForList("SELECT moves FROM game_runs WHERE letter_round = ? AND player = ?", String.class, round, me);
        if (!prior.isEmpty() && prior.getFirst().equals(letter.choices())) return hall(me);
        if (round != currentRound() || !prior.isEmpty()) throw conflict();
        var other = db.queryForList("SELECT moves FROM game_runs WHERE letter_round = ?", String.class, round);
        db.update("INSERT INTO game_runs(id,player,game,letter_round,moves) VALUES (?,?,'letters',?,?)",
            UUID.randomUUID(), me, round, letter.choices());
        if (!other.isEmpty()) {
            db.update("""
                UPDATE game_runs SET score = CASE WHEN player = ? THEN ? ELSE ? END, updated_at = clock_timestamp()
                WHERE letter_round = ?
                """, me, hits(letter.choices(), other.getFirst()), hits(other.getFirst(), letter.choices()), round);
            // Keep only the latest reveal. Earlier rounds still count on the board.
            db.update("UPDATE game_runs SET moves = '' WHERE letter_round = ?", round - 1);
        }
        activities.record("games", "letters", other.isEmpty() ? "sent" : "completed", "默契来信",
            other.isEmpty() ? "寄来了一封默契挑战，等你回信" : "回信了，快来揭晓两个人的答案", "/play/letters");
        return hall(me);
    }

    record Hand(List<Integer> player, List<Integer> dealer, Integer points) {}
    record Turn(List<Integer> moves, List<Integer> faces, Integer score, List<Hand> hands) {
        Turn(List<Integer> moves, List<Integer> faces, Integer score) {
            this(moves, faces, score, List.of());
        }
    }
    private record Run(String deck, String moves) {}

    @Transactional
    public Turn play(short me, String game, GameController.Move move) {
        String deck = switch (game) {
            case "memory" -> "0123456701234567";
            case "duel" -> "001122";
            case "highlow", "blackjack" -> PlayingCards.DECK;
            default -> throw invalid();
        };
        if (move.turn() == 0) {
            db.update("DELETE FROM game_runs WHERE updated_at < now() - interval '1 day' AND score IS NULL AND letter_round IS NULL");
            var cards = new ArrayList<>(Arrays.asList(deck.split("")));
            Collections.shuffle(cards);
            db.update("INSERT INTO game_runs(id,player,game,deck) VALUES (?,?,?,?) ON CONFLICT (id) DO NOTHING",
                move.id(), me, game, String.join("", cards));
        }
        var run = db.query("SELECT deck,moves FROM game_runs WHERE id = ? AND game = ? AND player = ? FOR UPDATE",
            (rs, i) -> new Run(rs.getString(1), rs.getString(2)), move.id(), game, me)
            .stream().findFirst().orElseThrow(GameService::conflict);
        char choice = Character.forDigit(move.choice(), 16);
        int size = run.moves.length();
        if (move.turn() != size) {
            // A response may have been lost after commit, including the final move.
            if (move.turn() == size - 1 && run.moves.charAt(size - 1) == choice)
                return replay(game, run.deck, run.moves);
            throw conflict();
        }
        String moves = run.moves + choice;
        var turn = replay(game, run.deck, moves);
        db.update("UPDATE game_runs SET moves = ?, score = ?, updated_at = clock_timestamp() WHERE id = ?",
            moves, turn.score(), move.id());
        if (turn.score() != null) {
            completed(game, turn.score());
        }
        return turn;
    }

    record Result(int score) {}

    @Transactional
    public Result finish(short me, String game, GameController.Replay replay) {
        int score = ActionReplay.score(game, replay.id(), replay.inputs());
        // Keep just the result. The input log is needed only while validating this request.
        int inserted = db.update("INSERT INTO game_runs(id,player,game,score) VALUES (?,?,?,?) ON CONFLICT (id) DO NOTHING",
            replay.id(), me, game, score);
        if (inserted == 1) {
            completed(game, score);
        } else if (!db.queryForObject("""
            SELECT EXISTS (SELECT 1 FROM game_runs WHERE id=? AND player=? AND game=? AND score=?)
            """, Boolean.class, replay.id(), me, game, score)) {
            throw conflict();
        }
        return new Result(score);
    }

    private void completed(String game, int score) {
        String title = switch (game) {
            case "memory" -> "星光翻翻乐";
            case "duel" -> "小熊猜拳";
            case "highlow" -> "扑克猜大小";
            case "blackjack" -> "二十一点";
            case "snake" -> "贪吃蛇";
            case "space" -> "星球保卫战";
            case "camp" -> "松湖七夜";
            default -> throw invalid();
        };
        activities.record("games", game, "completed", title, "完成一局，得了 " + score + " 分", "/play/" + game);
    }

    // Replay a bounded turn log. Only faces already played can leave the server.
    static Turn replay(String game, String deck, String log) {
        if (game.equals("highlow") || game.equals("blackjack")) return PlayingCards.replay(game, deck, log);
        List<Integer> moves = new ArrayList<>(), faces = new ArrayList<>();
        Set<Integer> matched = new HashSet<>();
        int points = 0;
        Integer score = null;
        for (int i = 0; i < log.length(); i++) {
            if (score != null) throw conflict();
            int card = Character.digit(log.charAt(i), 16);
            if (game.equals("memory")) {
                if (matched.contains(card) || (i % 2 == 1 && card == moves.getLast())) throw invalid();
                int face = deck.charAt(card) - '0';
                faces.add(face);
                if (i % 2 == 1 && face == faces.get(i - 1)) {
                    matched.add(card);
                    matched.add(moves.getLast());
                }
                if (matched.size() == 16 || i == 35) score = matched.size() * 5 + (35 - i);
            } else {
                if (card > 2 || Collections.frequency(moves, card) >= 2) throw invalid();
                int bear = deck.charAt(i) - '0';
                faces.add(bear);
                // 0 rock, 1 paper, 2 scissors.
                points += card == bear ? 10 : (card + 2) % 3 == bear ? 20 : 0;
                if (i == 5) score = points;
            }
            moves.add(card);
        }
        return new Turn(moves, faces, score);
    }

    static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "这一步无法走，请检查剩余的牌");
    }

    static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "这一局已更新或结束，请重新进入游戏");
    }
}
