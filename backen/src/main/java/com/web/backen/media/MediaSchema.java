package com.web.backen.media;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Additive bootstrap for both durable SQL and the isolated H2 preview. */
@Component
@DependsOnDatabaseInitialization
class MediaSchema {
    private final JdbcTemplate db;

    MediaSchema(JdbcTemplate db) {
        this.db = db;
    }

    @PostConstruct
    void migrate() {
        String imageType = db.execute((ConnectionCallback<String>) c ->
                c.getMetaData().getDatabaseProductName().equalsIgnoreCase("H2") ? "BLOB" : "MEDIUMBLOB");
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_series (
                    id CHAR(36) PRIMARY KEY,
                    owner_id BIGINT NOT NULL,
                    title VARCHAR(120) NOT NULL,
                    description TEXT NOT NULL,
                    media_kind VARCHAR(12) NOT NULL,
                    tags TEXT NOT NULL,
                    site_visible BOOLEAN NOT NULL DEFAULT FALSE,
                    cover_image %s,
                    cover_id CHAR(36),
                    cover_mime VARCHAR(32),
                    cover_bytes BIGINT NOT NULL DEFAULT 0,
                    created_ms BIGINT NOT NULL,
                    updated_ms BIGINT NOT NULL,
                    FOREIGN KEY (owner_id) REFERENCES users(id)
                )
                """.formatted(imageType));
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_series_sources (
                    series_id CHAR(36) PRIMARY KEY,
                    source_name VARCHAR(120) NOT NULL,
                    source_title VARCHAR(240) NOT NULL,
                    resource_url TEXT NOT NULL,
                    source_license VARCHAR(240) NOT NULL,
                    FOREIGN KEY (series_id) REFERENCES media_series(id) ON DELETE CASCADE
                )
                """);
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_episodes (
                    id CHAR(36) PRIMARY KEY,
                    series_id CHAR(36) NOT NULL,
                    title VARCHAR(120) NOT NULL,
                    description TEXT NOT NULL,
                    order_no INTEGER NOT NULL,
                    duration_seconds DOUBLE NOT NULL,
                    media_bytes BIGINT NOT NULL,
                    mime VARCHAR(32) NOT NULL,
                    created_ms BIGINT NOT NULL,
                    FOREIGN KEY (series_id) REFERENCES media_series(id) ON DELETE CASCADE
                )
                """);
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_video_copies (
                    id CHAR(36) PRIMARY KEY,
                    owner_id BIGINT NOT NULL,
                    source_id VARCHAR(200) NOT NULL,
                    title VARCHAR(120) NOT NULL,
                    compact BOOLEAN NOT NULL,
                    revision CHAR(64) NOT NULL,
                    total_bytes BIGINT NOT NULL,
                    received_bytes BIGINT NOT NULL DEFAULT 0,
                    updated_ms BIGINT NOT NULL,
                    episode_id CHAR(36) UNIQUE,
                    FOREIGN KEY (owner_id) REFERENCES users(id),
                    FOREIGN KEY (episode_id) REFERENCES media_episodes(id) ON DELETE CASCADE
                )
                """);
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_progress (
                    viewer_id BIGINT NOT NULL,
                    episode_id CHAR(36) NOT NULL,
                    position_seconds DOUBLE NOT NULL,
                    duration_seconds DOUBLE NOT NULL,
                    finished BOOLEAN NOT NULL,
                    updated_ms BIGINT NOT NULL,
                    PRIMARY KEY (viewer_id, episode_id),
                    FOREIGN KEY (viewer_id) REFERENCES users(id),
                    FOREIGN KEY (episode_id) REFERENCES media_episodes(id) ON DELETE CASCADE
                )
                """);
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_uploads (
                    id CHAR(36) PRIMARY KEY,
                    series_id CHAR(36) NOT NULL,
                    filename VARCHAR(255) NOT NULL,
                    title VARCHAR(120) NOT NULL,
                    description TEXT NOT NULL,
                    total_bytes BIGINT NOT NULL,
                    received_bytes BIGINT NOT NULL DEFAULT 0,
                    duration_seconds DOUBLE NOT NULL,
                    updated_ms BIGINT NOT NULL,
                    FOREIGN KEY (series_id) REFERENCES media_series(id) ON DELETE CASCADE
                )
                """);
        // Retry keys belong to active reservations only. Always generate disk identifiers on the server.
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_upload_requests (
                    series_id CHAR(36) NOT NULL,
                    request_id CHAR(36) NOT NULL,
                    upload_id CHAR(36) NOT NULL UNIQUE,
                    PRIMARY KEY (series_id, request_id),
                    FOREIGN KEY (upload_id) REFERENCES media_uploads(id) ON DELETE CASCADE
                )
                """);
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_bookmarks (
                    id CHAR(36) PRIMARY KEY,
                    viewer_id BIGINT NOT NULL,
                    title VARCHAR(240) NOT NULL,
                    resource_url TEXT NOT NULL,
                    source_label VARCHAR(120) NOT NULL,
                    source_license VARCHAR(240) NOT NULL DEFAULT '',
                    description TEXT NOT NULL,
                    created_ms BIGINT NOT NULL,
                    FOREIGN KEY (viewer_id) REFERENCES users(id)
                )
                """);
        // Newly saved attributions must not be guessed from a private bookmark's free-form notes.
        Boolean hasLicense = db.execute((ConnectionCallback<Boolean>) conn -> {
            try (var stmt = conn.createStatement(); var rows = stmt.executeQuery("SELECT * FROM media_bookmarks WHERE 1=0")) {
                var meta = rows.getMetaData();
                for (int i = 1; i <= meta.getColumnCount(); i++) {
                    if ("source_license".equalsIgnoreCase(meta.getColumnName(i))) return true;
                }
                return false;
            }
        });
        if (!Boolean.TRUE.equals(hasLicense)) {
            db.execute("ALTER TABLE media_bookmarks ADD COLUMN source_license VARCHAR(240) NOT NULL DEFAULT ''");
        }
        // Only explicit user deletions and abandoned uploads enter the queue.
        db.execute("""
                CREATE TABLE IF NOT EXISTS media_deletions (
                    file_id CHAR(36) PRIMARY KEY,
                    queued_ms BIGINT NOT NULL
                )
                """);
    }
}
