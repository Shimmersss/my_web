package com.web.backen.moonlit;

import com.web.backen.auth.QuotaService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

/** Exercise the same overlap on H2 and the isolated MySQL database, without timing sleeps. */
final class MoonlitStateChecks {
    private MoonlitStateChecks() {}

    static void concurrentClaimAndDraw(JdbcTemplate jdbc, TransactionTemplate tx, QuotaService quota) throws Exception {
        long userId = 50;
        jdbc.update("INSERT INTO users(id,username,password_hash,credits) VALUES (?,'snapshot-viewer','x',100)", userId);
        var writer = new MoonlitService(jdbc, tx, quota);
        var firstRead = new CompletableFuture<String>();
        var observed = new JdbcTemplate(Objects.requireNonNull(jdbc.getDataSource())) {
            @Override public List<Map<String, Object>> queryForList(String sql, Object... args) {
                if (sql.contains("FROM users") && sql.contains("FOR UPDATE")) firstRead.complete("user lock");
                return super.queryForList(sql, args);
            }
        };
        var reader = new MoonlitService(observed, tx, new QuotaService(observed) {
            @Override public int balance(long account) {
                int result = super.balance(account);
                firstRead.complete("unlocked balance");
                return result;
            }
        });

        var executor = Executors.newSingleThreadExecutor();
        try {
            // Keep both real writes uncommitted until the reader reaches the locking statement.
            // A regression to an ordinary balance read first will observe the old snapshot here.
            var reading = tx.execute(status -> {
                writer.draw(userId, "daily", 1);
                writer.draw(userId, "credits", 5, UUID.randomUUID().toString(), 3);
                var pending = executor.submit(() -> reader.state(userId));
                assertEquals("user lock", firstRead.orTimeout(8, TimeUnit.SECONDS).join());
                return pending;
            });
            var state = Objects.requireNonNull(reading).get(10, TimeUnit.SECONDS);
            assertEquals(87, state.get("credits")); // 100 + 2 - 5 × 3
            var daily = (Map<?, ?>) state.get("daily");
            assertEquals(true, daily.get("claimed"));
            var today = ((Map<?, ?>) daily.get("tarotCard")).get("variantId");
            var inventory = (List<?>) state.get("collection");
            assertEquals(6, inventory.stream().mapToInt(row -> (Integer) ((Map<?, ?>) row).get("count")).sum());
            assertTrue(inventory.stream().anyMatch(row -> today.equals(((Map<?, ?>) row).get("variantId"))));
            var history = (List<?>) state.get("history");
            assertEquals(6, history.size());
            assertEquals(5, history.stream().filter(row -> "credits".equals(((Map<?, ?>) row).get("method"))).count());
            assertTrue(history.stream().anyMatch(row -> row instanceof Map<?, ?> item
                    && "daily".equals(item.get("method")) && today.equals(item.get("variantId"))));
        } finally {
            executor.shutdownNow();
        }
    }
}
