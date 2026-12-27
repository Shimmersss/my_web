package com.web.backen.moonlit;

import com.web.backen.auth.AuthException;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Links a client confirmation to its immutable, ordered records. Only called after authentication.
 * No second copy of the card art, account balance or daily check-in is stored here.
 */
final class DrawReceipts {
    static final String SCHEMA = """
        CREATE TABLE IF NOT EXISTS moonlit_draw_receipts (
          user_id BIGINT NOT NULL,
          request_id VARCHAR(36) NOT NULL,
          slot_no INT NOT NULL,
          quantity INT NOT NULL,
          unit_price INT NOT NULL,
          batch_id VARCHAR(36) NOT NULL,
          spend_id BIGINT,
          draw_id VARCHAR(36) NOT NULL UNIQUE,
          PRIMARY KEY (user_id, request_id, slot_no),
          FOREIGN KEY (user_id) REFERENCES users(id),
          FOREIGN KEY (draw_id) REFERENCES moonlit_draws(id)
        )
        """;
    private static final Pattern REQUEST = Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    private final JdbcTemplate jdbc;

    DrawReceipts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    static void validate(String requestId) {
        if (requestId == null || !REQUEST.matcher(requestId).matches()) {
            throw new AuthException(400, "请重新确认本次抽取");
        }
    }

    void store(long user, String requestId, int slot, int quantity, int price, String batch, long spend, String drawId) {
        jdbc.update("""
            INSERT INTO moonlit_draw_receipts(user_id, request_id, slot_no, quantity, unit_price, batch_id, spend_id, draw_id)
            VALUES(?, ?, ?, ?, ?, ?, ?, ?)
            """, user, requestId, slot, quantity, price, batch, spend, drawId);
    }

    Optional<Batch> find(long user, String requestId) {
        var rows = jdbc.query("""
            SELECT r.batch_id, r.quantity, r.unit_price, r.slot_no, d.id, d.card_id, d.result_type, d.acquisition_count
            FROM moonlit_draw_receipts r
            JOIN moonlit_draws d ON d.id=r.draw_id AND d.user_id=r.user_id
            WHERE r.user_id=? AND r.request_id=? ORDER BY r.slot_no
            """, (rs, index) -> {
                var card = MoonlitDeck.byId(rs.getString("card_id"));
                if (card == null || rs.getInt("slot_no") != index) throw invalidReceipt();
                int count = rs.getInt("acquisition_count");
                var item = new LinkedHashMap<>(card);
                item.put("count", count);
                item.put("previous", count - 1);
                item.put("method", "credits");
                item.put("drawId", rs.getString("id"));
                item.put("resultType", rs.getString("result_type"));
                return new Slot(rs.getString("batch_id"), rs.getInt("quantity"), rs.getInt("unit_price"), item);
            }, user, requestId);
        if (rows.isEmpty()) return Optional.empty();
        var first = rows.get(0);
        if (first.quantity() != rows.size() || rows.stream().anyMatch(row ->
                !first.batch().equals(row.batch()) || first.price() != row.price() || first.quantity() != row.quantity())) {
            throw invalidReceipt();
        }
        return Optional.of(new Batch(first.batch(), first.price(), rows.stream().map(Slot::item).toList()));
    }

    private static AuthException invalidReceipt() {
        return new AuthException(500, "抽取记录暂时无法核对，请稍后查看收藏库");
    }

    private record Slot(String batch, int quantity, int price, Map<String, Object> item) {}

    record Batch(String batch, int price, List<Map<String, Object>> items) {
        Map<String, Object> response(int balance) {
            for (Map<String, Object> item : items) item.put("credits", balance);
            if (items.size() == 1) return items.get(0);
            return Map.of("batchId", batch, "count", items.size(), "credits", balance, "results", items);
        }
    }
}
