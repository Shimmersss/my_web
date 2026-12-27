package com.web.backen.moonlit;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.QuotaService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

class MoonlitReceiptTest {
    private JdbcTemplate jdbc;
    private TransactionTemplate tx;
    private QuotaService quota;
    private MoonlitService service;
    private final String id = UUID.randomUUID().toString();

    @BeforeEach void setUp() {
        var ds = new DriverManagerDataSource("jdbc:h2:mem:" + id + ";MODE=MySQL;DB_CLOSE_DELAY=-1");
        jdbc = new JdbcTemplate(ds);
        new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(ds);
        new MoonlitSchemaMigration(jdbc).migrate();
        tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
        quota = new QuotaService(jdbc);
        quota.initializeDefaults();
        jdbc.update("INSERT INTO users(id,username,password_hash,credits) VALUES (1,'one','x',100),(2,'two','x',40)");
        service = new MoonlitService(jdbc, tx, quota);
    }

    @Test void restartFindsTheHistoryIndexAndOnlyRepairsItWhenAbsent() {
        var migration = new MoonlitSchemaMigration(jdbc);
        assertFalse(migration.ensureHistoryIndex());
        jdbc.execute("DROP INDEX idx_moonlit_draws_user_created");
        assertTrue(migration.ensureHistoryIndex());
        migration.migrate();
        assertFalse(migration.ensureHistoryIndex());
    }

    @Test void accountScopedReceiptsSurviveServiceReplacementWithoutReplayingTheDebit() {
        var first = service.draw(1, "credits", 10, id, 3);
        var next = new MoonlitService(jdbc, tx, quota);
        assertEquals(first, next.receipt(1, id));
        assertEquals(Map.of("confirmed", false), next.receipt(2, id));
        assertEquals(first, next.draw(1, "credits", 10, id, 3));
        assertEquals(70, quota.balance(1));
        assertEquals(10, count("moonlit_draws"));
        assertEquals(1, count("credit_transactions"));
        assertNotEquals(first.get("batchId"), next.draw(2, "credits", 10, id, 3).get("batchId"));
        assertEquals(10, quota.balance(2));
        next.draw(1, "credits", 1);
        assertEquals(67, next.receipt(1, id).get("credits"));
    }

    @Test void clientPriceAndQuantityCannotChangeOnRetry() {
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 1, null, 3));
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 1, id, null));
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 1, id, 2));
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 2, id, 3));
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 1, "almost", 3));
        assertThrows(AuthException.class, () -> service.draw(1, "daily", 1, id, 3));
        assertEquals(0, count("credit_transactions"));
        var first = service.draw(1, "credits", 1, id, 3);
        quota.updateMoonlitCreditPerDraw(4);
        assertEquals(first, service.draw(1, "credits", 1, id, 3));
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 5, id, 3));
        assertThrows(AuthException.class, () -> service.draw(1, "credits", 1, id, 4));
        assertEquals(97, quota.balance(1));
    }

    @Test void rollbackOfPartialBatchIncludesInventoryDrawsAndReceipt() {
        var failing = new MoonlitService(jdbc, tx, quota, new SecureRandom() {
            int i;
            @Override public int nextInt(int bound) {
                if (++i == 4) throw new IllegalStateException("interrupted");
                return 0;
            }
        });
        assertThrows(IllegalStateException.class, () -> failing.draw(1, "credits", 5, id, 3));
        for (String table : List.of("moonlit_draw_receipts", "moonlit_draws", "moonlit_collections", "credit_transactions")) {
            assertEquals(0, count(table));
        }
        assertEquals(100, quota.balance(1));
        service.draw(1, "credits", 5, id, 3);
        assertEquals(85, quota.balance(1));
    }

    @Test void rejectedWhenAccountLosesEligibilityWhileDrawIsWaitingForLock() throws Exception {
        var locked = new CountDownLatch(1);
        var allowCommit = new CountDownLatch(1);
        var pool = Executors.newFixedThreadPool(2);
        try {
            var disabling = pool.submit(() -> tx.executeWithoutResult(status -> {
                jdbc.update("UPDATE users SET enabled=FALSE WHERE id=1");
                locked.countDown();
                try { assertTrue(allowCommit.await(8, TimeUnit.SECONDS)); }
                catch (InterruptedException e) { throw new AssertionError(e); }
            }));
            assertTrue(locked.await(8, TimeUnit.SECONDS));
            var blocked = pool.submit(() -> assertThrows(AuthException.class,
                    () -> service.draw(1, "credits", 5, id, 3)));
            assertThrows(java.util.concurrent.TimeoutException.class, () -> blocked.get(140, TimeUnit.MILLISECONDS));
            allowCommit.countDown();
            disabling.get(8, TimeUnit.SECONDS);
            assertEquals(403, blocked.get(8, TimeUnit.SECONDS).getStatus());
            jdbc.update("UPDATE users SET enabled=TRUE,role='MATCHMAKING_TRIAL' WHERE id=1");
            assertEquals(403, assertThrows(AuthException.class, () -> service.draw(1, "credits", 5, id, 3)).getStatus());
            assertEquals(100, quota.balance(1));
            assertEquals(0, count("moonlit_draws"));
            assertEquals(0, count("credit_transactions"));
        } finally {
            allowCommit.countDown();
            pool.shutdownNow();
        }
    }

    @Test void historyUsesTransactionAndSlotWhenAllTimestampsAreIdentical() {
        var batch = service.draw(1, "credits", 5, id, 3);
        var last = service.draw(1, "credits", 1, UUID.randomUUID().toString(), 3);
        jdbc.update("UPDATE moonlit_draws SET created_at='2025-08-01 23:07:54'");
        var history = (List<?>) service.state(1).get("history");
        assertEquals(last.get("drawId"), ((Map<?,?>) history.get(0)).get("drawId"));
        var cards = (List<?>) batch.get("results");
        for (int i = 0; i < 5; i++) {
            assertEquals(((Map<?,?>) cards.get(i)).get("drawId"), ((Map<?,?>) history.get(5 - i)).get("drawId"));
        }
    }

    @Test void stateReadsOneCommittedCheckinAndPurchaseSnapshot() throws Exception {
        MoonlitStateChecks.concurrentClaimAndDraw(jdbc, tx, quota);
    }

    @Test void concurrentRetriesKeepCardOrderAndRepeatedVariants() throws Exception {
        service = new MoonlitService(jdbc, tx, quota, new SecureRandom() {
            @Override public int nextInt(int bound) { return 0; }
        });
        var pool = Executors.newFixedThreadPool(4);
        var start = new CountDownLatch(1);
        try {
            var jobs = IntStream.range(0, 4).mapToObj(i -> pool.submit(() -> {
                start.await();
                return service.draw(1, "credits", 5, id, 3);
            })).toList();
            start.countDown();
            var first = jobs.get(0).get(10, TimeUnit.SECONDS);
            for (var job : jobs) assertEquals(first, job.get(10, TimeUnit.SECONDS));
            assertEquals(85, quota.balance(1));
            var rows = (List<?>) first.get("results");
            for (int i = 0; i < 5; i++) assertEquals(i + 1, ((Map<?,?>) rows.get(i)).get("count"));
            var data = service.state(1);
            assertEquals(List.of(Map.of("variantId", "major-00-theme-01", "count", 5)), data.get("collection"));
            assertEquals(5, ((List<?>) data.get("history")).size());
            assertEquals(1, count("credit_transactions"));
        } finally {
            pool.shutdownNow();
        }
    }

    private int count(String table) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
    }
}
