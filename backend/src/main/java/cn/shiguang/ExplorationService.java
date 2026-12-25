package cn.shiguang;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class ExplorationService {
    private final JdbcTemplate db;
    private final ActivityService activities;
    private final ObjectMapper json;

    ExplorationService(JdbcTemplate db, ActivityService activities, ObjectMapper json) {
        this.db = db;
        this.activities = activities;
        this.json = json;
    }

    // Private checkpoints only. The ranked seven-night game still requires a validated replay.
    record Snapshot(
        @Min(1) @Max(1) int version,
        @Min(0) @Max(4608) int x, @Min(0) @Max(3456) int y,
        @Min(0) @Max(840000) int elapsed,
        @Min(1) @Max(100) int health, @Min(0) @Max(100) int hunger,
        @Min(0) @Max(999) int wood, @Min(0) @Max(999) int stone, @Min(0) @Max(999) int food,
        @Min(0) @Max(15) int equipment, @Min(0) @Max(15) int lights,
        @NotNull @Size(max=2048) List<@NotNull @Min(0) @Max(2047) Integer> harvested,
        @NotNull @Size(max=64) List<@NotNull @Min(0) @Max(63) Integer> defeated
    ) {}
    record Checkpoint(@PositiveOrZero int revision, @Valid @NotNull Snapshot state) {}

    Checkpoint read(short player) {
        return db.query("SELECT revision, snapshot FROM camp_exploration WHERE player=?", (rs,n) -> {
            try {
                return new Checkpoint(rs.getInt(1), json.readValue(rs.getString(2), Snapshot.class));
            } catch (JsonProcessingException e) {
                throw new IllegalStateException("无法读取松湖存档", e);
            }
        },player).stream().findFirst().orElse(null);
    }

    @Transactional
    Checkpoint save(short player, Checkpoint checkpoint) {
        String payload;
        try {
            payload = json.writeValueAsString(checkpoint.state());
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("存档格式错误", e);
        }
        int changed = checkpoint.revision() == 0
            ? db.update("INSERT INTO camp_exploration(player,revision,snapshot) VALUES (?,1,?::jsonb) ON CONFLICT DO NOTHING",player,payload)
            : db.update("UPDATE camp_exploration SET revision=revision+1,snapshot=?::jsonb WHERE player=? AND revision=?",
                payload,player,checkpoint.revision());
        if (changed == 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "另一台设备已有新存档，请刷新后继续");
        activities.record("games","camp-world","updated","松湖七夜","保存了大世界探索进度","/play/camp");
        return new Checkpoint(checkpoint.revision()+1,checkpoint.state());
    }
}
