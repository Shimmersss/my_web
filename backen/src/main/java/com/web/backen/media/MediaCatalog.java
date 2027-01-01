package com.web.backen.media;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static com.web.backen.media.MediaInput.id;
import static com.web.backen.media.MediaInput.missing;
import static com.web.backen.media.MediaModels.*;

@Repository
class MediaCatalog {
    static final long UPLOAD_LIFETIME_MS = 24 * 60 * 60 * 1000L;
    private static final String ACCESS = """
            JOIN users publisher ON publisher.id=s.owner_id
            WHERE (s.owner_id=? OR (s.site_visible=TRUE AND publisher.enabled=TRUE AND publisher.role='ROOT'))
            """;
    private static final String UPLOADS = """
            SELECT u.id, u.series_id, u.filename, u.total_bytes, u.received_bytes, u.title,
                   u.description, u.duration_seconds, u.updated_ms, r.request_id
            FROM media_uploads u JOIN media_series s ON s.id=u.series_id
            LEFT JOIN media_upload_requests r ON r.upload_id = u.id WHERE s.owner_id=?
            """;
    private static final RowMapper<Upload> UPLOAD = (rs, row) -> new Upload(rs.getString(1), rs.getString(2),
            rs.getString(3), rs.getLong(4), rs.getLong(5), rs.getString(6), rs.getString(7), rs.getDouble(8),
            rs.getLong(9), rs.getString(10));

    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final MediaFiles files;

    MediaCatalog(JdbcTemplate db, TransactionTemplate tx, MediaFiles files) {
        this.db = db;
        this.tx = tx;
        this.files = files;
    }

    /** All writes take the same owner lock first, including quota checks and expired upload collection. */
    <T> T write(AuthUser actor, Supplier<T> operation) {
        return tx.execute(status -> {
            // A queued operation cannot use an earlier role after demotion or account suspension.
            if (!actor.enabled() || actor.isMatchmakingTrial() || db.queryForList("""
                    SELECT id FROM users WHERE id=? AND enabled=TRUE AND role=? FOR UPDATE
                    """, Long.class, actor.id(), actor.role()).isEmpty()) {
                throw new AuthException(403, "账号状态已变化，请刷新页面");
            }
            return operation.get();
        });
    }

    /** A disabled account must still release expired, never-published uploads. */
    void collect(long owner, Runnable operation) {
        tx.executeWithoutResult(status -> {
            if (db.queryForList("SELECT id FROM users WHERE id=? FOR UPDATE", Long.class, owner).isEmpty()) return;
            operation.run();
        });
    }

    void lockMine(long owner, String seriesId) {
        if (db.queryForList("SELECT id FROM media_series WHERE id=? AND owner_id=? FOR UPDATE",
                String.class, id(seriesId), owner).isEmpty()) throw missing();
    }

    Library library(AuthUser user) {
        return tx.execute(status -> {
            long owner = user.id();
            return new Library(series(owner, null), bookmarks(owner),
                    db.query(UPLOADS + " AND u.updated_ms>? ORDER BY u.updated_ms DESC", UPLOAD, owner, deadline()),
                    quota(owner), copies(owner, null));
        });
    }

    List<VideoCopy> copies(long owner, String key) {
        String filter = key == null ? " ORDER BY c.updated_ms DESC" : " AND c.id=?";
        Object[] args = key == null ? new Object[]{owner, deadline()} : new Object[]{owner, deadline(), id(key)};
        return db.query("""
                SELECT c.id,c.source_id,c.title,c.compact,c.total_bytes,c.received_bytes,c.updated_ms,
                       e.series_id,c.revision
                FROM media_video_copies c LEFT JOIN media_episodes e ON c.episode_id=e.id
                WHERE c.owner_id=? AND (c.episode_id IS NOT NULL OR c.updated_ms>?)
                """ + filter, (rs, i) -> new VideoCopy(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getBoolean(4), rs.getLong(5), rs.getLong(6), rs.getLong(7), rs.getString(8), rs.getString(9)), args);
    }

    Series single(long viewer, String seriesId) {
        return series(viewer, id(seriesId)).stream().findFirst().orElseThrow(MediaInput::missing);
    }

    /** Two scoped queries keep the response consistent without one query per title or disclosing other viewers. */
    private List<Series> series(long viewer, String filter) {
        String restriction = filter == null ? "" : " AND s.id=?";
        Object[] params = filter == null ? new Object[]{viewer} : new Object[]{viewer, filter};
        Object[] episodeParams = filter == null ? new Object[]{viewer, viewer} : new Object[]{viewer, viewer, filter};
        Map<String, List<Episode>> bySeries = new HashMap<>();
        db.query("""
                SELECT e.id, e.title, e.description, e.order_no, e.duration_seconds, e.media_bytes, e.mime,
                       e.created_ms, e.series_id, p.position_seconds, p.duration_seconds, p.finished, p.updated_ms
                FROM media_episodes e JOIN media_series s ON s.id=e.series_id
                LEFT JOIN media_progress p ON p.episode_id=e.id AND p.viewer_id=?
                """ + ACCESS + restriction + " ORDER BY e.series_id, e.order_no, e.id", (RowCallbackHandler) rs -> {
            String work = rs.getString(9);
            String episode = rs.getString(1);
            Progress progress = rs.getObject(13) == null ? null :
                    new Progress(rs.getDouble(10), rs.getDouble(11), rs.getBoolean(12), rs.getLong(13));
            bySeries.computeIfAbsent(work, k -> new ArrayList<>()).add(new Episode(episode, rs.getString(2),
                    rs.getString(3), rs.getInt(4), rs.getDouble(5), rs.getLong(6), rs.getString(7),
                    "/api/media/series/" + work + "/episodes/" + episode + "/stream", rs.getLong(8), progress));
        }, episodeParams);
        return db.query("""
                SELECT s.id, s.title, s.description, s.media_kind, s.tags, s.cover_id,
                       s.site_visible, s.owner_id, s.created_ms, s.updated_ms,
                       x.source_name, x.source_title, x.resource_url, x.source_license FROM media_series s
                LEFT JOIN media_series_sources x ON x.series_id=s.id
                """ + ACCESS + restriction + " ORDER BY s.updated_ms DESC, s.id", (rs, i) -> {
            String seriesId = rs.getString(1);
            String tags = rs.getString(5);
            String cover = rs.getString(6);
            Source source = null;
            if (rs.getString(11) != null) {
                String url = MediaInput.sourceUrl(rs.getString(13), rs.getLong(8) == viewer);
                source = new Source(url.isBlank() ? "手动添加" : rs.getString(11),
                        rs.getString(12), url, rs.getString(14));
            }
            return new Series(seriesId, rs.getString(2), rs.getString(3), rs.getString(4),
                    tags.isEmpty() ? List.of() : List.of(tags.split("\n")),
                    cover == null ? null : "/api/media/series/" + seriesId + "/cover?v=" + cover,
                    rs.getBoolean(7), viewer == rs.getLong(8), rs.getLong(9), rs.getLong(10),
                    bySeries.getOrDefault(seriesId, List.of()), source);
        }, params);
    }

    List<Bookmark> bookmarks(long viewer) {
        return db.query("""
                SELECT id, title, resource_url, source_label, description, created_ms, source_license
                FROM media_bookmarks WHERE viewer_id=? ORDER BY created_ms DESC, id
                """, (rs, i) -> new Bookmark(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getLong(6), rs.getString(7)), viewer);
    }

    long number(String sql, Object... params) {
        Long value = db.queryForObject(sql, Long.class, params);
        return value == null ? 0 : value;
    }

    Quota quota(long owner) {
        long used = number("SELECT SUM(cover_bytes) FROM media_series WHERE owner_id=?", owner)
                + number("""
                SELECT SUM(e.media_bytes) FROM media_episodes e JOIN media_series s ON s.id=e.series_id
                WHERE s.owner_id=?
                """, owner);
        long reserved = number("""
                SELECT SUM(u.total_bytes) FROM media_uploads u JOIN media_series s ON s.id=u.series_id
                WHERE s.owner_id=? AND u.updated_ms>?
                """, owner, deadline());
        reserved += number("""
                SELECT SUM(total_bytes) FROM media_video_copies
                WHERE owner_id=? AND episode_id IS NULL AND updated_ms>?
                """, owner, deadline());
        return new Quota(used, reserved, files.maxBytes, files.maxFileBytes, MediaFiles.COVER, MediaFiles.CHUNK);
    }

    /** Serialize the disk space check and its reservation across both upload paths. */
    synchronized <T> T reserve(AuthUser actor, Supplier<T> operation) {
        return write(actor, operation);
    }

    private long pendingCopies(long owner) {
        return number("SELECT COUNT(*) FROM media_video_copies WHERE owner_id=? AND episode_id IS NULL AND updated_ms>?",
                owner, deadline());
    }

    void checkSeriesLimit(long owner) {
        if (number("SELECT COUNT(*) FROM media_series WHERE owner_id=?", owner) + pendingCopies(owner) >= 100) {
            throw new AuthException(409, "每位用户最多可创建 100 部作品");
        }
    }

    void checkTransfer(long owner, long bytes) {
        if (bytes < 1 || bytes > files.maxFileBytes) throw new AuthException(413, "文件超过单集大小限制");
        long pending = pendingCopies(owner) + number("""
                SELECT COUNT(*) FROM media_uploads u JOIN media_series s ON s.id=u.series_id
                WHERE s.owner_id=? AND u.updated_ms>?
                """, owner, deadline());
        if (pending >= 8) throw new AuthException(409, "请先完成或取消待传任务，每人最多保留 8 个");
        long episodes = number("""
                SELECT COUNT(*) FROM media_episodes e JOIN media_series s ON s.id=e.series_id WHERE s.owner_id=?
                """, owner);
        if (episodes + pending >= 1200) throw new AuthException(409, "个人分集总数已达上限");
        checkQuota(owner, bytes);
        long outstanding = number("SELECT SUM(total_bytes-received_bytes) FROM media_uploads WHERE updated_ms>?", deadline())
                + number("SELECT SUM(total_bytes-received_bytes) FROM media_video_copies WHERE episode_id IS NULL AND updated_ms>?",
                deadline());
        files.requireSpace(bytes, outstanding);
    }

    void checkQuota(long owner, long increase) {
        Quota q = quota(owner);
        if (increase > 0 && q.maxBytes() - q.usedBytes() - q.reservedBytes() < increase) {
            throw new AuthException(413, "个人空间不足，可删除已上传资源或取消待传任务");
        }
    }

    Upload upload(long owner, String uploadId) {
        return db.query(UPLOADS + " AND u.id=? AND u.updated_ms>?", UPLOAD, owner, id(uploadId), deadline())
                .stream().findFirst().orElseThrow(MediaInput::missing);
    }

    Asset episode(long viewer, String seriesId, String episodeId) {
        return db.query("""
                SELECT e.id, e.media_bytes, e.mime FROM media_episodes e JOIN media_series s ON s.id=e.series_id
                """ + ACCESS + " AND s.id=? AND e.id=?", (rs, n) ->
                new Asset(rs.getString(1), rs.getLong(2), rs.getString(3), null),
                viewer, id(seriesId), id(episodeId)).stream().findFirst().orElseThrow(MediaInput::missing);
    }

    private static final String COVER_ACCESS = ACCESS +
            " AND s.id=? AND s.cover_id IS NOT NULL AND s.cover_image IS NOT NULL";

    private static String coverTag(String id, long publisher, long viewer) {
        return publisher == viewer ? id : id + "-public";
    }

    String coverVersion(long viewer, String seriesId) {
        return db.query("SELECT s.cover_id, s.owner_id FROM media_series s " + COVER_ACCESS,
                (rs, n) -> coverTag(rs.getString(1), rs.getLong(2), viewer),
                viewer, id(seriesId)).stream().findFirst().orElseThrow(MediaInput::missing);
    }

    Asset cover(long viewer, String seriesId) {
        return db.query("""
                SELECT s.cover_id, s.cover_mime, s.cover_image, s.owner_id FROM media_series s
                """ + COVER_ACCESS, (rs, n) -> {
            long publisher = rs.getLong(4);
            String version = coverTag(rs.getString(1), publisher, viewer);
            String mime = rs.getString(2);
            byte[] bytes = rs.getBytes(3);
            if (publisher != viewer) {
                bytes = MediaCoverMetadata.publicView(bytes, mime);
            }
            return new Asset(version, bytes.length, mime, bytes);
        }, viewer, id(seriesId)).stream().findFirst().orElseThrow(MediaInput::missing);
    }

    static long deadline() {
        return System.currentTimeMillis() - UPLOAD_LIFETIME_MS;
    }
}
