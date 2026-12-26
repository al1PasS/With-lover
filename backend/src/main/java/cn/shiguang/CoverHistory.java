package cn.shiguang;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@Component
class CoverHistory {
    private static final int PAGE_SIZE = 12;
    private final JdbcTemplate db;

    CoverHistory(JdbcTemplate db) { this.db = db; }

    record Entry(long id, Instant replacedAt, String imageUrl) {}
    record Page(List<Entry> entries, Long nextBefore) {}

    // Serialize replacements, including the first write when site_settings has no cover row.
    void lock() {
        db.query("SELECT pg_advisory_xact_lock(hashtext('shiguang:cover'),0)", rs -> {});
    }

    void archive(String previous, Instant replacedAt) {
        db.update("INSERT INTO cover_history(replaced_at,image_value) VALUES (?, NULLIF(?, ''))",
            java.sql.Timestamp.from(replacedAt), previous);
    }

    void delete(long id) {
        if (db.update("DELETE FROM cover_history WHERE id=?", id) == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "这张历史封面已经删除");
    }

    Page list(Long before) {
        String where = before == null ? "" : " WHERE id < ?";
        var rows = db.query("SELECT id, replaced_at FROM cover_history" + where + " ORDER BY id DESC LIMIT " + (PAGE_SIZE + 1),
            (rs, i) -> {
                long id = rs.getLong("id");
                return new Entry(id, rs.getTimestamp("replaced_at").toInstant(), "/api/v1/media/cover/history/" + id);
            }, before == null ? new Object[0] : new Object[]{before});
        if (rows.size() <= PAGE_SIZE) return new Page(rows, null);
        return new Page(rows.subList(0, PAGE_SIZE), rows.get(PAGE_SIZE - 1).id());
    }

    String image(long id) {
        return db.query("SELECT COALESCE(image_value,'') FROM cover_history WHERE id=?",
            (rs, i) -> rs.getString(1), id).stream().findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
