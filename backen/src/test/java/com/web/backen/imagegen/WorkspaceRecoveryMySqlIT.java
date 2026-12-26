package com.web.backen.imagegen;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.QuotaService;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.config.BabelDocConfig;
import com.web.backen.config.ImageGenerationConfig;
import com.web.backen.config.LlmConfig;
import com.web.backen.config.PptGenerationConfig;
import com.web.backen.config.TranslationConfig;
import com.web.backen.config.ZoteroConfig;
import com.web.backen.ppt.PptGenerationService;
import com.web.backen.ppt.PptGenerationSession;
import com.web.backen.ppt.PptInputExtractor;
import com.web.backen.translate.TranslationService;
import com.web.backen.translate.TranslationSession;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;

/** Run explicitly with a disposable MySQL service, never the application datasource. */
class WorkspaceRecoveryMySqlIT {
    @TempDir Path storage;
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void failedRefundTransactionsSurviveRestartAndCompetingRecovery() throws Exception {
        String url = Objects.requireNonNull(System.getenv("WEB_TEST_MYSQL_URL"));
        assertTrue(url.matches("jdbc:mysql://127\\.0\\.0\\.1:[0-9]+/(?:\\?.*)?"));
        String user = Objects.requireNonNull(System.getenv("WEB_TEST_MYSQL_USER"));
        String password = Objects.requireNonNull(System.getenv("WEB_TEST_MYSQL_PASSWORD"));
        String database = "web_workbench_" + UUID.randomUUID().toString().replace("-", "");
        JdbcTemplate admin = new JdbcTemplate(new DriverManagerDataSource(url, user, password));
        admin.execute("CREATE DATABASE " + database);
        int path = url.indexOf('/', "jdbc:mysql://".length()) + 1;
        var source = new DriverManagerDataSource(url.substring(0, path) + database + url.substring(path), user, password);
        new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(source);
        JdbcTemplate jdbc = new JdbcTemplate(source);
        var transactions = new TransactionTemplate(new DataSourceTransactionManager(source));
        AtomicBoolean interruptCommit = new AtomicBoolean(true);
        // Match the Spring transaction boundary of QuotaService when constructing the
        // recovery services without the main application's datasource or startup hooks.
        var quota = new QuotaService(jdbc) {
            @Override public void refund(long id, String reason) {
                transactions.executeWithoutResult(status -> {
                    super.refund(id, reason);
                    if (interruptCommit.get()) throw new IllegalStateException("force rollback before commit");
                });
            }
        };
        quota.initializeDefaults();
        jdbc.update("INSERT INTO users(id,username,password_hash,role,credits) VALUES(1,'member','x','USER',40)");
        var spends = Objects.requireNonNull(transactions.execute(status -> List.of(
                quota.spend(1, 4, "TRANSLATE", "tr01", "translation"),
                quota.spend(1, 10, "PPT", "ppt01", "presentation"),
                quota.spend(1, 2, "IMAGE", "img01", "image"))));
        var tr = new TranslationSession("tr01", "coast.pdf", taskDir("translation", "tr01"));
        tr.setUserId(1);
        tr.setStatus("error");
        tr.setCreatedAt(System.currentTimeMillis());
        tr.setCreditTransactionId(spends.get(0));
        tr.setRefundPending(true);
        mapper.writeValue(tr.getMetadataPath().toFile(), tr);
        var ppt = new PptGenerationSession("ppt01", "Coast", taskDir("ppt", "ppt01"));
        ppt.setUserId(1);
        ppt.setStatus("cancelled");
        ppt.setCreditTransactionId(spends.get(1));
        ppt.setRefundPending(true);
        mapper.writeValue(ppt.getMetadataPath().toFile(), ppt);
        var image = new ImageGenerationSession("img01", "Sea", taskDir("image", "img01"));
        image.setUserId(1);
        image.setStatus("failed");
        image.setCreditTransactionId(spends.get(2));
        image.setRefundPending(true);
        mapper.writeValue(image.getMetadataPath().toFile(), image);
        List<Path> metadata = List.of(tr.getMetadataPath(), ppt.getMetadataPath(), image.getMetadataPath());

        restart(jdbc, quota);
        assertEquals(24, quota.balance(1));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM credit_refund_claims", Integer.class));
        for (Path file : metadata) assertTrue(mapper.readTree(file.toFile()).path("refundPending").asBoolean());

        interruptCommit.set(false);
        var pool = Executors.newFixedThreadPool(3);
        var begin = new CountDownLatch(1);
        try {
            var recover = pool.submit(() -> { begin.await(); restart(jdbc, quota); return null; });
            var retries = spends.stream().map(id -> pool.submit(() -> {
                begin.await();
                quota.refund(id, "concurrent retry");
                return null;
            })).toList();
            begin.countDown();
            recover.get(25, TimeUnit.SECONDS);
            for (var retry : retries) retry.get(25, TimeUnit.SECONDS);
        } finally { pool.shutdownNow(); }

        restart(jdbc, quota);
        assertEquals(40, quota.balance(1));
        assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM credit_refund_claims", Integer.class));
        assertEquals(3, jdbc.queryForObject("SELECT COUNT(*) FROM credit_transactions WHERE kind='REFUND'", Integer.class));
        for (int i = 0; i < metadata.size(); i++) {
            var state = mapper.readTree(metadata.get(i).toFile());
            assertTrue(state.path("creditRefunded").asBoolean());
            assertFalse(state.path("refundPending").asBoolean(true));
            assertEquals(spends.get(i).longValue(), state.path("creditTransactionId").asLong());
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM credit_transactions WHERE kind='REFUND' AND related_transaction_id=?",
                    Integer.class, spends.get(i)));
        }
        assertEquals("member", mapper.valueToTree(quota.users()).path(0).path("username").asText());
        assertTrue(mapper.valueToTree(quota.transactions()).path(0).has("balance_after"));
        // The same account data is serialized for the web client on H2 and MySQL.
        transactions.executeWithoutResult(status -> quota.claimDailyCheckin(1L));
        jdbc.update("UPDATE credit_transactions SET created_at=? WHERE kind='DAILY_CHECKIN'",
                java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")).atTime(12, 0));
        var leader = mapper.valueToTree(quota.dailyCheckinLeaderboard()).path(0);
        assertEquals("member", leader.path("username").asText());
        assertEquals(2, leader.path("amount").asInt());
        assertEquals(3, leader.size());
        System.out.println("Workspace recovery passed with isolated database " + database);
    }

    private Path taskDir(String area, String id) throws Exception {
        return Files.createDirectories(storage.resolve(area).resolve(id));
    }

    private void restart(JdbcTemplate jdbc, QuotaService quota) throws Exception {
        var config = new TranslationConfig();
        config.setStorageDir(storage.resolve("translation").toString());
        var tr = new TranslationService(null, null, config, mapper, quota);
        var slides = new PptGenerationConfig();
        slides.setStorageDir(storage.resolve("ppt").toString());
        var ppt = new PptGenerationService(slides, new PptInputExtractor(slides, mapper), null, mapper, quota);
        var pictures = new ImageGenerationConfig();
        pictures.setStorageDir(storage.resolve("image").toString());
        var settings = new RuntimeConfigService(jdbc, new LlmConfig(), new BabelDocConfig(), new ZoteroConfig());
        var image = new ImageGenerationService(pictures, new OpenAiImageClient(settings, pictures, mapper), mapper, quota, settings);
        try {
            tr.initialize();
            ppt.initialize();
            image.initialize();
        } finally {
            image.shutdown();
            ppt.shutdown();
            tr.shutdown();
        }
    }
}
