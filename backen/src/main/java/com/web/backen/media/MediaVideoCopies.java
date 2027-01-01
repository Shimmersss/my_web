package com.web.backen.media;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import com.web.backen.discovery.DiscoveryVideos;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;

import static com.web.backen.media.MediaInput.*;
import static com.web.backen.media.MediaModels.VideoCopy;

/** A durable private reservation. No episode or playable URL exists until the final validated commit. */
@Service
class MediaVideoCopies {
    static final int BLOCK = 2 * 1024 * 1024;
    private final MediaCatalog catalog;
    private final JdbcTemplate db;
    private final MediaFiles files;
    private final MediaRetirement retirement;
    private final DiscoveryVideos videos;

    MediaVideoCopies(MediaCatalog catalog, JdbcTemplate db, MediaFiles files,
                     MediaRetirement retirement, DiscoveryVideos videos) {
        this.catalog = catalog;
        this.db = db;
        this.files = files;
        this.retirement = retirement;
        this.videos = videos;
    }

    private VideoCopy find(AuthUser actor, String key) {
        return catalog.copies(actor.id(), key).stream().findFirst().orElseThrow(MediaInput::missing);
    }

    VideoCopy begin(AuthUser actor, DiscoveryVideos.Info info) {
        return catalog.reserve(actor, () -> {
            // Match exact provider identifiers, including case, independently of the database collation.
            for (VideoCopy old : catalog.copies(actor.id(), null)) {
                if (old.sourceId().equals(info.sourceId())) {
                    if (old.seriesId() == null && !old.revision().equals(info.revision())) {
                        throw new AuthException(409, "同一片源已有其他版本的缓存，请先完成或取消原任务");
                    }
                    return old;
                }
            }
            catalog.checkSeriesLimit(actor.id());
            catalog.checkTransfer(actor.id(), info.bytes());
            String key = newId();
            String title = info.title();
            if (title.length() > 100) title = title.substring(0, Character.isHighSurrogate(title.charAt(99)) ? 99 : 100);
            db.update("""
                    INSERT INTO media_video_copies
                        (id,owner_id,source_id,title,compact,revision,total_bytes,updated_ms)
                    VALUES (?,?,?,?,?,?,?,?)
                    """, key, actor.id(), info.sourceId(), title, info.compact(), info.revision(),
                    info.bytes(), System.currentTimeMillis());
            return find(actor, key);
        });
    }

    record Step(@JsonUnwrapped VideoCopy copy, int reusedBytes) {}

    Step next(AuthUser actor, String key, long offset, Runnable recheckSession) {
        VideoCopy plan = find(actor, key);
        if (offset < 0 || offset > plan.bytes()) throw invalid("缓存起点无效");
        if (plan.seriesId() != null || plan.offset() != offset) return new Step(plan, 0);
        // A remote host must never hold a database connection or block another write by this user.
        int count = (int) Math.min(BLOCK, plan.bytes() - offset);
        var chunk = videos.chunk(actor.id(), plan.sourceId(), plan.compact(), plan.revision(), offset, count);
        if (chunk.data().length != count || !plan.revision().equals(chunk.info().revision())
                || !plan.sourceId().equals(chunk.info().sourceId()) || plan.bytes() != chunk.info().bytes()) {
            throw new AuthException(409, "片源已变化，未写入本次分段");
        }
        return catalog.write(actor, () -> {
            // A password reset or logout can revoke the session while the origin is still sending data.
            recheckSession.run();
            VideoCopy current = find(actor, key);
            if (current.seriesId() != null || current.offset() != offset) return new Step(current, 0);
            files.append(key, offset, chunk.data());
            long now = System.currentTimeMillis();
            boolean complete = offset + count == current.bytes();
            if (complete) publish(actor, current, chunk.info(), now);
            db.update("UPDATE media_video_copies SET received_bytes=?, updated_ms=?, episode_id=? WHERE id=?",
                    offset + count, now, complete ? key : null, key);
            return new Step(find(actor, key), chunk.reusedBytes());
        });
    }

    private void publish(AuthUser actor, VideoCopy copy, DiscoveryVideos.Info info, long now) {
        String filename = info.mime().equals("video/mp4") ? "video.mp4" : "video.webm";
        String mime = files.inspect(copy.id(), copy.bytes(), filename);
        if (!info.mime().equals(mime)) throw invalid("视频格式与片源声明不符，未加入片库");
        String series = newId();
        String credit = info.license() + (info.credit().isBlank() ? "" : " · " + info.credit());
        db.update("""
                INSERT INTO media_series
                  (id,owner_id,title,description,media_kind,tags,site_visible,created_ms,updated_ms)
                VALUES (?,?,?,?,'film','本机缓存',FALSE,?,?)
                """, series, actor.id(), copy.title(), info.name() + " · " + info.quality() + "\n" + credit, now, now);
        db.update("""
                INSERT INTO media_series_sources (series_id,source_name,source_title,resource_url,source_license)
                VALUES (?,?,?,?,?)
                """, series, info.name(), info.title(), info.url(), credit);
        db.update("""
                INSERT INTO media_episodes
                  (id,series_id,title,description,order_no,duration_seconds,media_bytes,mime,created_ms)
                VALUES (?,?,?,?,1,?,?,?,?)
                """, copy.id(), series, copy.title(), credit, info.duration(), copy.bytes(), mime, now);
    }

    boolean cancel(AuthUser actor, String key) {
        return catalog.write(actor, () -> {
            VideoCopy copy = find(actor, key);
            if (copy.seriesId() != null) throw new AuthException(409, "已完成缓存，请在片库中管理作品");
            retirement.queue(List.of(copy.id()));
            db.update("DELETE FROM media_video_copies WHERE id=?", copy.id());
            return true;
        });
    }
}
