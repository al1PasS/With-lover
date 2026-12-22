package cn.shiguang;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.SqlArrayValue;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.text.Normalizer;
import java.util.*;

@Service
class ChallengeService {
    static final List<String> WORDS = List.of(
        "牙刷","毛巾","肥皂","梳子","吹风机","牙膏","拖鞋","镜子","洗衣机","衣架",
        "雨伞","钥匙","书包","帽子","围巾","手套","眼镜","手表","自行车","行李箱",
        "勺子","筷子","叉子","平底锅","电饭煲","冰箱","菜刀","水壶","杯子","碗",
        "台灯","闹钟","沙发","椅子","枕头","剪刀","铅笔","橡皮","尺子","书本",
        "手机","耳机","键盘","鼠标","相机","电视机","遥控器","电风扇","插线板","手电筒",
        "扫帚","拖把","垃圾桶","纸巾盒","水桶","花瓶","篮球","羽毛球拍","钱包","口罩"
    );

    private final JdbcTemplate db;
    private final ActivityService activities;
    ChallengeService(JdbcTemplate db, ActivityService activities) {
        this.db = db;
        this.activities = activities;
    }

    record View(UUID id, String game, boolean mine, String answer, String hint,
                List<String> options, List<String> guesses, Integer score) {}

    // Avoid fetching media on every scoreboard refresh, and never expose a pending answer to the guesser.
    List<View> list(short me) {
        return db.query("""
            SELECT id, game, author, answer, hint, options, guesses, score FROM game_challenges
            """, (rs, i) -> {
            boolean mine = rs.getShort("author") == me;
            Integer score = rs.getObject("score", Integer.class);
            var guesses = List.of((String[]) rs.getArray("guesses").getArray());
            return new View(rs.getObject("id", UUID.class), rs.getString("game"), mine,
                mine || score != null ? rs.getString("answer") : null,
                mine || !guesses.isEmpty() ? rs.getString("hint") : "",
                List.of((String[]) rs.getArray("options").getArray()), guesses, score);
        });
    }

    String media(String game, String id) {
        return db.query("SELECT media FROM game_challenges WHERE game=? AND id::text=? AND score IS NULL",
            (rs, i) -> Base64.getEncoder().encodeToString(rs.getBytes(1)), game, id)
            .stream().findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "这一题已结束或被撤回"));
    }

    private static String title(String game) {
        return switch (game) {
            case "draw" -> "你画我猜";
            case "hum" -> "十秒哼歌";
            default -> throw invalid("没有这款游戏");
        };
    }

    @Transactional
    public void create(short me, String game, GameController.Challenge draft) {
        String title = title(game);
        String answer = draft.answer().strip();
        String hint = draft.hint().strip();
        if (normalized(answer).isEmpty() || answer.chars().anyMatch(Character::isISOControl)
                || hint.chars().anyMatch(Character::isISOControl)) throw invalid("请输入有效的题目和提示");
        var options = new ArrayList<String>();
        if (game.equals("draw")) {
            if (!WORDS.contains(answer) || !hint.isEmpty()) throw invalid("请使用日常物品题库中的题目");
            var others = new ArrayList<>(WORDS);
            others.remove(answer);
            Collections.shuffle(others);
            options.addAll(others.subList(0, 3));
            options.add(answer);
            Collections.shuffle(options);
        }
        byte[] media = ChallengeMedia.decode(game, draft.media());
        // Serialize creation even when both tabs are opening an empty slot.
        db.queryForList("SELECT pg_advisory_xact_lock(19001)");
        var previous = list(me).stream().filter(v -> v.mine && v.game.equals(game)).findFirst().orElse(null);
        if (previous != null && previous.id.equals(draft.id())) return;
        if (previous != null && (previous.score == null || !previous.id.equals(draft.previousId()))) throw conflict();
        if (previous != null) db.update("DELETE FROM game_challenges WHERE id=?", previous.id);
        int added = db.update("""
            INSERT INTO game_challenges(id, game, author, answer, hint, options, media)
            VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING
            """, draft.id(), game, me, answer, hint, new SqlArrayValue("text", options.toArray()), media);
        if (added != 1) throw conflict();
        activities.record("games", game, "sent", title,
            game.equals("draw") ? "画了一件日常物品，等你来猜" : "哼了一小段旋律，等你来猜歌名", "/play/" + game);
    }

    @Transactional
    public void guess(short me, String game, GameController.Guess guess) {
        String title = title(game);
        var row = db.query("""
            SELECT author, answer, options, guesses, score FROM game_challenges WHERE game=? AND id=? FOR UPDATE
            """, (rs, i) -> new View(guess.id(), game, rs.getShort("author") == me, rs.getString("answer"), "",
                List.of((String[])rs.getArray("options").getArray()), List.of((String[])rs.getArray("guesses").getArray()),
                rs.getObject("score", Integer.class)), game, guess.id()).stream().findFirst().orElseThrow(ChallengeService::conflict);
        if (row.mine) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "只能由对方来猜");
        String text = guess.text().strip();
        String key = normalized(text);
        if (key.isEmpty() || text.chars().anyMatch(Character::isISOControl)
            || (game.equals("draw") && !row.options.contains(text))) throw invalid("请填写有效的答案");
        int turn = row.guesses.size();
        if (guess.turn() == turn - 1 && row.guesses.getLast().equals(text)) return;
        if (row.score != null || turn != guess.turn()) throw conflict();
        if (row.guesses.stream().anyMatch(g -> normalized(g).equals(key))) throw invalid("这个答案猜过了，换一个试试");
        boolean hit = normalized(row.answer).equals(key);
        boolean drawing = game.equals("draw");
        boolean done = hit || turn == (drawing ? 1 : 2);
        int score = hit ? 100 - turn * (drawing ? 50 : 30) : 0;
        db.update("""
            UPDATE game_challenges SET guesses=array_append(guesses,?::text), score=?,
              media=CASE WHEN ? THEN NULL ELSE media END WHERE id=?
            """, text, done ? score : null, done, row.id);
        if (done) {
            db.update("INSERT INTO game_runs(id,player,game,score) VALUES (?,?,?,?)", UUID.randomUUID(), me, game, score);
            activities.record("games", game, "completed", title,
                hit ? "猜对了，得到 " + score + " 分" : "这次没猜中，来看看答案吧", "/play/" + game);
        }
    }

    @Transactional
    public void withdraw(short me, String game, String id) {
        String title = title(game);
        if (db.update("DELETE FROM game_challenges WHERE id::text=? AND game=? AND author=? AND score IS NULL",
                id, game, me) != 1) throw conflict();
        activities.record("games", game, "withdrawn", title, "撤回了一道题", "/play/" + game);
    }

    static String normalized(String value) {
        return Normalizer.normalize(value, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
            .replaceAll("[\\p{Z}\\p{P}\\s]+", "");
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
    private static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "题目已更新，请查看最新进度");
    }
}
