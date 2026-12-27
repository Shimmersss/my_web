package com.web.backen.moonlit;

import com.web.backen.config.SchemaIndexes;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class MoonlitSchemaMigration {
    private static final Logger log = LoggerFactory.getLogger(MoonlitSchemaMigration.class);
    private final JdbcTemplate jdbc;
    public MoonlitSchemaMigration(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    @PostConstruct
    void migrate() {
        jdbc.execute("CREATE TABLE IF NOT EXISTS moonlit_collections (user_id BIGINT NOT NULL, card_id VARCHAR(32) NOT NULL, acquisitions INT NOT NULL DEFAULT 0, display_theme INT NOT NULL DEFAULT 0, first_acquired_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, card_id), FOREIGN KEY (user_id) REFERENCES users(id))");
        jdbc.execute("CREATE TABLE IF NOT EXISTS moonlit_draws (id VARCHAR(36) PRIMARY KEY, user_id BIGINT NOT NULL, card_id VARCHAR(32) NOT NULL, method VARCHAR(16) NOT NULL, result_type VARCHAR(16) NOT NULL, acquisition_count INT NOT NULL, draw_date DATE NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id))");
        jdbc.execute(DrawReceipts.SCHEMA);
        // First local previews stored ordered slots, but no transaction number between batches.
        boolean hasSpend = Boolean.TRUE.equals(jdbc.query("SELECT * FROM moonlit_draw_receipts WHERE 1=0", rs -> {
            var fields = rs.getMetaData();
            for (int i = 1; i <= fields.getColumnCount(); i++) {
                if ("spend_id".equalsIgnoreCase(fields.getColumnName(i))) return true;
            }
            return false;
        }));
        if (!hasSpend) jdbc.execute("ALTER TABLE moonlit_draw_receipts ADD COLUMN spend_id BIGINT");
        try {
            ensureHistoryIndex();
        } catch (DataAccessException unavailable) {
            log.warn("月下抽取记录索引初始化失败，将继续使用现有表结构", unavailable);
        }
    }

    boolean ensureHistoryIndex() {
        return Boolean.TRUE.equals(jdbc.execute((ConnectionCallback<Boolean>) connection ->
                SchemaIndexes.createIfMissing(connection, "moonlit_draws", "idx_moonlit_draws_user_created",
                        "CREATE INDEX idx_moonlit_draws_user_created ON moonlit_draws(user_id, created_at)")));
    }
}
