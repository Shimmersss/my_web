package com.web.backen.moonlit;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.QuotaService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

@Service
public class MoonlitService {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final QuotaService quota;
    private final SecureRandom random;
    private final DrawReceipts receipts;

    @org.springframework.beans.factory.annotation.Autowired
    public MoonlitService(JdbcTemplate jdbc, TransactionTemplate tx, QuotaService quota) {
        this(jdbc, tx, quota, new SecureRandom());
    }

    MoonlitService(JdbcTemplate jdbc, TransactionTemplate tx, QuotaService quota, SecureRandom random) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.quota = quota;
        this.random = random;
        this.receipts = new DrawReceipts(jdbc);
    }

    public Map<String, Object> state(long userId) {
        return tx.execute(status -> {
            // Acquire the same lock as check-in and paid draws before the first snapshot read.
            // Otherwise a concurrent claim can appear in the locking daily read but not the balance.
            MoonlitRecords.lockUser(jdbc, userId);
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("credits", quota.balance(userId));
            out.put("price", quota.moonlitCreditPerDraw());
            out.put("daily", quota.dailyCheckinStatus(userId));
            out.put("deckVersion", MoonlitDeck.VERSION);
            // H2 uppercases unquoted column labels. Explicit keys keep the H2 and MySQL payloads identical.
            out.put("collection", jdbc.query("""
                    SELECT card_id, acquisitions FROM moonlit_collections
                    WHERE user_id=? AND card_id LIKE 'major-%-theme-%' ORDER BY card_id
                    """, (rs, index) -> Map.of("variantId", rs.getString(1), "count", rs.getInt(2)), userId));
            out.put("history", jdbc.query("""
                    SELECT d.card_id, d.method, d.result_type, d.acquisition_count, d.created_at, d.id
                    FROM moonlit_draws d
                    LEFT JOIN moonlit_draw_receipts r ON r.draw_id=d.id AND r.user_id=d.user_id
                    WHERE d.user_id=?
                    ORDER BY d.created_at DESC, r.spend_id DESC, r.batch_id DESC, r.slot_no DESC, d.id DESC LIMIT 50
                    """, (rs, index) -> Map.of("variantId", rs.getString(1), "method", rs.getString(2),
                    "resultType", rs.getString(3), "count", rs.getInt(4), "at", rs.getTimestamp(5),
                    "drawId", rs.getString(6)), userId));
            return out;
        });
    }

    public Map<String, Object> receipt(long userId, String requestId) {
        DrawReceipts.validate(requestId);
        return receipts.find(userId, requestId)
                .map(batch -> batch.response(quota.balance(userId)))
                .orElseGet(() -> Map.of("confirmed", false));
    }

    public Map<String, Object> draw(long userId, String method, int count) {
        return draw(userId, method, count, null, null);
    }

    public Map<String, Object> draw(long userId, String method, int count, String requestId, Integer expectedPrice) {
        if ("daily".equals(method)) {
            if (count != 1 || requestId != null || expectedPrice != null) throw new AuthException(400, "每日抽卡仅支持单抽");
            return tx.execute(status -> {
                MoonlitRecords.lockUser(jdbc, userId);
                Map<String, Object> daily = quota.claimDailyCheckin(userId);
                @SuppressWarnings("unchecked") var saved = (Map<String, Object>) daily.get("tarotCard");
                if (saved == null) throw new AuthException(500, "今日牌读取失败");
                var out = new LinkedHashMap<>(saved);
                out.put("method", "daily");
                out.put("credits", quota.balance(userId));
                out.put("daily", daily);
                return out;
            });
        }
        if (!"credits".equals(method)) throw new AuthException(400, "抽取方式无效");
        if (count != 1 && count != 5 && count != 10) throw new AuthException(400, "积分抽卡仅支持单抽、五连或十连");
        if (requestId != null || expectedPrice != null) {
            DrawReceipts.validate(requestId);
            if (expectedPrice == null || expectedPrice < 1) throw new AuthException(400, "请先确认本次抽取价格");
        }
        return tx.execute(status -> {
            // Serialise receipt lookup, debit, inventory and all slots with the existing per-user draw lock.
            if (jdbc.queryForList("""
                    SELECT id FROM users WHERE id=? AND enabled=TRUE AND role IN ('USER','ROOT') FOR UPDATE
                    """, Long.class, userId).isEmpty()) {
                throw new AuthException(403, "账号已变更，无法抽取");
            }
            if (requestId != null) {
                var prior = receipts.find(userId, requestId);
                if (prior.isPresent()) {
                    DrawReceipts.Batch batch = prior.get();
                    if (batch.items().size() != count || expectedPrice != batch.price()) {
                        throw new AuthException(409, "这次抽取已完成，请核对原记录");
                    }
                    return batch.response(quota.balance(userId));
                }
            }
            int price = quota.moonlitCreditPerDraw();
            if (expectedPrice != null && expectedPrice != price) throw new AuthException(409, "单价已变化，请重新确认");
            if (price < 1 || price > Integer.MAX_VALUE / count) throw new AuthException(409, "本次抽取价格无效");
            String batch = UUID.randomUUID().toString();
            long spend = quota.spend(userId, price * count, "moonlit-draw", batch, "月下独立主题卡 x" + count);
            var results = new ArrayList<Map<String, Object>>(count);
            LocalDate today = LocalDate.now(ZoneId.of("Asia/Shanghai"));
            for (int slot = 0; slot < count; slot++) {
                String id = count == 1 ? batch : UUID.randomUUID().toString();
                String variant = (String) MoonlitDeck.randomCard(random).get("variantId");
                results.add(MoonlitRecords.record(jdbc, userId, variant, "credits", today, id));
                if (requestId != null) receipts.store(userId, requestId, slot, count, price, batch, spend, id);
            }
            return new DrawReceipts.Batch(batch, price, results).response(quota.balance(userId));
        });
    }

    public void setDisplay(long userId, String variantId, int theme) {
        // Old callers cannot turn an acquisition count into ownership of another theme.
        if (MoonlitDeck.byId(variantId) == null || theme != 0) throw new AuthException(400, "每个主题是独立卡片，不提供升级切换");
        Integer owned = jdbc.queryForObject("SELECT COUNT(*) FROM moonlit_collections WHERE user_id=? AND card_id=? AND acquisitions>0",
                Integer.class, userId, variantId);
        if (owned == null || owned == 0) throw new AuthException(404, "尚未收藏这张主题卡");
    }
}
