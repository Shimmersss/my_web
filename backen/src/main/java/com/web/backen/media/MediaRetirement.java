package com.web.backen.media;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;

import static com.web.backen.media.MediaCatalog.deadline;

/** A deletion becomes durable with the metadata change; disk I/O happens only after commit. */
@Component
class MediaRetirement {
    private static final Logger log = LoggerFactory.getLogger(MediaRetirement.class);
    private final MediaCatalog catalog;
    private final JdbcTemplate db;
    private final MediaFiles files;

    MediaRetirement(MediaCatalog catalog, JdbcTemplate db, MediaFiles files) {
        this.catalog = catalog;
        this.db = db;
        this.files = files;
    }

    void queue(List<String> ids) {
        if (ids.isEmpty()) return;
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("媒体删除必须在事务中登记");
        }
        long now = System.currentTimeMillis();
        db.batchUpdate("INSERT INTO media_deletions(file_id, queued_ms) VALUES (?, ?)", ids, 100,
                (s, key) -> { s.setString(1, key); s.setLong(2, now); });
        // The callback intentionally uses no database connection. A crash here leaves the durable
        // cleanup queue for the next sweep. The scheduler also removes receipts for retired files.
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                for (String key : ids) files.retire(key);
            }
        });
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 900_000)
    void sweep() {
        List<Long> users = db.queryForList("""
                SELECT DISTINCT s.owner_id FROM media_uploads u JOIN media_series s ON u.series_id=s.id
                WHERE u.updated_ms<=?
                UNION SELECT owner_id FROM media_video_copies WHERE episode_id IS NULL AND updated_ms<=?
                ORDER BY owner_id LIMIT 128
                """, Long.class, deadline(), deadline());
        for (long owner : users) {
            try {
                catalog.collect(owner, () -> {
                    List<String> stale = db.queryForList("""
                            SELECT u.id FROM media_uploads u JOIN media_series s ON u.series_id=s.id
                            WHERE u.updated_ms<=? AND s.owner_id=?
                            """, String.class, deadline(), owner);
                    List<String> copies = db.queryForList("""
                            SELECT id FROM media_video_copies WHERE episode_id IS NULL AND updated_ms<=? AND owner_id=?
                            """, String.class, deadline(), owner);
                    queue(copies);
                    for (String key : copies) db.update("DELETE FROM media_video_copies WHERE id=?", key);
                    queue(stale);
                    for (String key : stale) db.update("DELETE FROM media_uploads WHERE id=?", key);
                });
            } catch (RuntimeException retryNextSweep) {
                log.warn("放映馆过期分片暂未处理，稍后重试");
            }
        }
        List<String> pending = db.queryForList("""
                SELECT d.file_id FROM media_deletions d
                WHERE NOT EXISTS (SELECT 1 FROM media_episodes e WHERE e.id=d.file_id)
                  AND NOT EXISTS (SELECT 1 FROM media_uploads u WHERE u.id=d.file_id)
                  AND NOT EXISTS (SELECT 1 FROM media_video_copies c WHERE c.id=d.file_id)
                ORDER BY d.queued_ms LIMIT 512
                """, String.class);
        for (String key : pending) {
            if (files.retire(key)) {
                db.update("DELETE FROM media_deletions WHERE file_id=?", key);
            } else {
                db.update("UPDATE media_deletions SET queued_ms=? WHERE file_id=?", System.currentTimeMillis(), key);
            }
        }
    }
}
