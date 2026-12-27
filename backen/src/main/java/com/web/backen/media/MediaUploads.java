package com.web.backen.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.web.backen.media.MediaCatalog.deadline;
import static com.web.backen.media.MediaInput.*;
import static com.web.backen.media.MediaModels.*;

@Service
class MediaUploads {
    static final int MAX_EPISODES_PER_SERIES = 500;
    private final MediaCatalog catalog;
    private final JdbcTemplate db;
    private final MediaFiles files;
    private final MediaRetirement retirement;
    private final MediaSlots proofs = new MediaSlots(1, 2);

    MediaUploads(MediaCatalog catalog, JdbcTemplate db, MediaFiles files, MediaRetirement retirement) {
        this.catalog = catalog;
        this.db = db;
        this.files = files;
        this.retirement = retirement;
    }

    /** Serialize new reservations on this single storage server, not the transfer of individual chunks. */
    synchronized Upload begin(AuthUser actor, String key, JsonNode data) {
        String requestId = requestId(data);
        String filename = text(data, "filename", "", 255, true);
        MediaFormats.extension(filename);
        String stem = filename.substring(0, filename.lastIndexOf('.')).strip();
        if (stem.length() > 100) stem = stem.substring(0, Character.isHighSurrogate(stem.charAt(99)) ? 99 : 100);
        String name = title(data, stem);
        String detail = description(data, "");
        JsonNode declared = data.path("bytes");
        if (!declared.isIntegralNumber() || !declared.canConvertToLong() || declared.longValue() < 1) {
            throw invalid("请选择非空文件");
        }
        long bytes = declared.longValue();
        if (bytes > files.maxFileBytes) throw new AuthException(413, "文件超过单集大小限制");
        double duration = seconds(data, "duration");
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            if (requestId != null) {
                List<String> ids = db.queryForList("""
                        SELECT upload_id FROM media_upload_requests WHERE series_id=? AND request_id=?
                        """, String.class, key, requestId);
                if (!ids.isEmpty()) {
                    Upload active = catalog.upload(actor.id(), ids.get(0));
                    if (active.bytes() != bytes || !active.filename().equals(filename)
                            || !active.title().equals(name) || !active.description().equals(detail)
                            || active.duration() != duration) {
                        throw new AuthException(409, "上传请求编号已用于其他任务，请重新选择文件");
                    }
                    return active;
                }
            }
            checkLimits(actor.id(), key);
            catalog.checkQuota(actor.id(), bytes);
            long outstanding = catalog.number(
                    "SELECT SUM(total_bytes-received_bytes) FROM media_uploads WHERE updated_ms>?", deadline());
            files.requireSpace(bytes, outstanding);
            String uploadId = newId();
            db.update("""
                    INSERT INTO media_uploads
                      (id,series_id,filename,title,description,total_bytes,duration_seconds,updated_ms)
                    VALUES (?,?,?,?,?,?,?,?)
                    """, uploadId, key, filename, name, detail, bytes, duration, System.currentTimeMillis());
            if (requestId != null) {
                db.update("INSERT INTO media_upload_requests(series_id, request_id, upload_id) VALUES (?,?,?)",
                        key, requestId, uploadId);
            }
            return catalog.upload(actor.id(), uploadId);
        });
    }

    Resume status(AuthUser actor, String uploadId) {
        Upload upload = catalog.upload(actor.id(), uploadId);
        if (upload.offset() == 0) return new Resume(upload, null);
        if (!proofs.acquire(actor.id())) throw new AuthException(429, "正在核对其他文件，请稍后重试");
        try {
            // Only tail appends are permitted, so hashing this immutable prefix needs no DB or owner lock.
            Proof proof = files.proof(upload);
            if (catalog.upload(actor.id(), uploadId).offset() != upload.offset()) {
                throw new AuthException(409, "上传进度已变动，请重新获取续传位置");
            }
            return new Resume(upload, proof);
        } finally {
            proofs.release(actor.id());
        }
    }

    private void checkLimits(long owner, String seriesId) {
        long pending = catalog.number("""
                SELECT COUNT(*) FROM media_uploads u JOIN media_series s ON s.id=u.series_id
                WHERE s.owner_id=? AND u.updated_ms>?
                """, owner, deadline());
        if (pending >= 8) throw new AuthException(409, "请先完成或取消待传任务，每人最多保留 8 个");
        long episodes = catalog.number("""
                SELECT COUNT(*) FROM media_episodes e JOIN media_series s ON s.id=e.series_id WHERE s.owner_id=?
                """, owner);
        if (episodes + pending >= 1200) throw new AuthException(409, "个人分集总数已达上限");
        long planned = catalog.number("SELECT COUNT(*) FROM media_uploads WHERE series_id=? AND updated_ms>?",
                seriesId, deadline()) + catalog.number("SELECT COUNT(*) FROM media_episodes WHERE series_id=?", seriesId);
        if (planned >= MAX_EPISODES_PER_SERIES) throw new AuthException(409, "单部作品最多可收录 500 集");
    }

    Upload append(AuthUser actor, String uploadId, long offset, byte[] chunk) {
        if (chunk.length == 0 || chunk.length > MediaFiles.CHUNK) throw invalid("分块大小无效");
        return catalog.write(actor, () -> {
            Upload upload = catalog.upload(actor.id(), uploadId);
            if (upload.offset() != offset) throw new AuthException(409, "上传进度已变动，请重新获取续传位置");
            if (chunk.length > upload.bytes() - offset) throw invalid("分块超出文件长度");
            files.append(upload.id(), offset, chunk);
            db.update("UPDATE media_uploads SET received_bytes=?, updated_ms=? WHERE id=?",
                    offset + chunk.length, System.currentTimeMillis(), upload.id());
            return catalog.upload(actor.id(), upload.id());
        });
    }

    Series complete(AuthUser actor, String uploadId) {
        return catalog.write(actor, () -> {
            // The immutable upload UUID doubles as the episode key. A lost response never duplicates it.
            List<String> previous = db.queryForList("""
                    SELECT e.series_id FROM media_episodes e JOIN media_series s ON s.id=e.series_id
                    WHERE e.id=? AND s.owner_id=?
                    """, String.class, id(uploadId), actor.id());
            if (!previous.isEmpty()) return catalog.single(actor.id(), previous.get(0));
            Upload upload = catalog.upload(actor.id(), uploadId);
            if (upload.offset() != upload.bytes()) throw new AuthException(409, "文件尚未上传完毕");
            String key = upload.seriesId();
            catalog.lockMine(actor.id(), key);
            String mime = files.inspect(upload);
            long order = catalog.number("SELECT COUNT(*) FROM media_episodes WHERE series_id=?", key) + 1;
            long now = System.currentTimeMillis();
            db.update("""
                    INSERT INTO media_episodes
                        (id,series_id,title,description,order_no,duration_seconds,media_bytes,mime,created_ms)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    """, uploadId, key, upload.title(), upload.description(), order,
                    upload.duration(), upload.bytes(), mime, now);
            db.update("DELETE FROM media_uploads WHERE id=?", uploadId);
            db.update("UPDATE media_series SET updated_ms=? WHERE id=?", now, key);
            return catalog.single(actor.id(), key);
        });
    }

    boolean cancel(AuthUser actor, String uploadId) {
        return catalog.write(actor, () -> {
            Upload upload = catalog.upload(actor.id(), uploadId);
            retirement.queue(List.of(upload.id()));
            db.update("DELETE FROM media_uploads WHERE id=?", upload.id());
            return true;
        });
    }
}
