package com.web.backen.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;

import static com.web.backen.media.MediaInput.*;
import static com.web.backen.media.MediaModels.*;

@Service
class MediaLibrary {
    private final MediaCatalog catalog;
    private final JdbcTemplate db;
    private final MediaRetirement retirement;

    MediaLibrary(MediaCatalog catalog, JdbcTemplate db, MediaRetirement retirement) {
        this.catalog = catalog;
        this.db = db;
        this.retirement = retirement;
    }

    Series create(AuthUser actor, JsonNode data) {
        Source source = source(data);
        boolean share = shared(actor, data, false);
        if (source != null && share) throw invalid("请先将来源存入私人资料库，再核对分享许可");
        return catalog.write(actor, () -> {
            if (catalog.number("SELECT COUNT(*) FROM media_series WHERE owner_id=?", actor.id()) >= 100) {
                throw new AuthException(409, "每位用户最多可创建 100 部作品");
            }
            String key = newId();
            long now = System.currentTimeMillis();
            db.update("""
                    INSERT INTO media_series
                        (id,owner_id,title,description,media_kind,tags,site_visible,created_ms,updated_ms)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    """, key, actor.id(), title(data, ""), description(data, ""), kind(data, "series"),
                    String.join("\n", tags(data, List.of())), share, now, now);
            if (source != null) {
                db.update("""
                        INSERT INTO media_series_sources
                            (series_id,source_name,source_title,resource_url,source_license) VALUES (?,?,?,?,?)
                        """, key, source.name(), source.title(), source.url(), source.license());
            }
            return catalog.single(actor.id(), key);
        });
    }

    Series edit(AuthUser actor, String key, JsonNode data) {
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            Series old = catalog.single(actor.id(), key);
            boolean share = shared(actor, data, old.shared());
            if (old.source() != null && !old.shared() && share && !flag(data, "confirmSourceShare", false)) {
                throw new AuthException(403, "请确认有权分享本作品及来源署名");
            }
            db.update("""
                    UPDATE media_series SET title=?,description=?,media_kind=?,tags=?,site_visible=?,updated_ms=?
                    WHERE id=? AND owner_id=?
                    """, title(data, old.title()), description(data, old.description()), kind(data, old.kind()),
                    String.join("\n", tags(data, old.tags())), share,
                    System.currentTimeMillis(), key, actor.id());
            return catalog.single(actor.id(), key);
        });
    }

    private boolean shared(AuthUser actor, JsonNode data, boolean fallback) {
        boolean requested = flag(data, "shared", fallback);
        if (requested && !actor.isRoot()) throw new AuthException(403, "只有管理员可以发布站内分享");
        return requested;
    }

    boolean delete(AuthUser actor, String key) {
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            List<String> files = db.queryForList("""
                    SELECT id FROM media_episodes WHERE series_id=?
                    UNION ALL SELECT id FROM media_uploads WHERE series_id=?
                    """, String.class, key, key);
            retirement.queue(files);
            db.update("DELETE FROM media_series WHERE id=? AND owner_id=?", key, actor.id());
            return true;
        });
    }

    Series cover(AuthUser actor, String key, byte[] bytes, String contentType) {
        String mime = bytes == null ? null : MediaFormats.cover(bytes);
        if (mime != null && !mime.equalsIgnoreCase(contentType)) throw invalid("封面格式与文件内容不符");
        int size = bytes == null ? 0 : bytes.length;
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            long oldSize = catalog.number("SELECT cover_bytes FROM media_series WHERE id=?", key);
            catalog.checkQuota(actor.id(), size - oldSize);
            db.update("""
                    UPDATE media_series SET cover_image=?,cover_id=?,cover_mime=?,cover_bytes=?,updated_ms=?
                    WHERE id=? AND owner_id=?
                    """, bytes, bytes == null ? null : newId(), mime, size, System.currentTimeMillis(), key, actor.id());
            return catalog.single(actor.id(), key);
        });
    }

    Series editEpisode(AuthUser actor, String key, String episodeId, JsonNode data) {
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            Episode episode = catalog.single(actor.id(), key).episodes().stream()
                    .filter(item -> item.id().equals(id(episodeId))).findFirst().orElseThrow(MediaInput::missing);
            db.update("UPDATE media_episodes SET title=?,description=? WHERE id=? AND series_id=?",
                    title(data, episode.title()), description(data, episode.description()), episodeId, key);
            return touched(actor.id(), key);
        });
    }

    Series deleteEpisode(AuthUser actor, String key, String episodeId) {
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            int deleted = db.update("DELETE FROM media_episodes WHERE id=? AND series_id=?", id(episodeId), key);
            if (deleted == 0) throw missing();
            retirement.queue(List.of(episodeId));
            reorder(key, episodeIds(key));
            return touched(actor.id(), key);
        });
    }

    Series reorder(AuthUser actor, String key, JsonNode data) {
        JsonNode ids = data.path("episodeIds");
        if (!ids.isArray() || ids.size() > MediaUploads.MAX_EPISODES_PER_SERIES) throw invalid("请提交完整分集顺序");
        List<String> requested = new ArrayList<>();
        for (JsonNode item : ids) requested.add(id(item.asText("")));
        return catalog.write(actor, () -> {
            catalog.lockMine(actor.id(), key);
            List<String> current = episodeIds(key);
            if (current.size() != requested.size() || !new HashSet<>(current).equals(new HashSet<>(requested))) {
                throw new AuthException(409, "分集列表已变动，请刷新后再排序");
            }
            reorder(key, requested);
            return touched(actor.id(), key);
        });
    }

    private List<String> episodeIds(String seriesId) {
        return db.queryForList("SELECT id FROM media_episodes WHERE series_id=? ORDER BY order_no, id",
                String.class, seriesId);
    }

    private void reorder(String key, List<String> ids) {
        List<Object[]> batch = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) batch.add(new Object[]{i + 1, ids.get(i), key});
        if (!batch.isEmpty()) {
            db.batchUpdate("UPDATE media_episodes SET order_no=? WHERE id=? AND series_id=?", batch);
        }
    }

    private Series touched(long owner, String key) {
        db.update("UPDATE media_series SET updated_ms=? WHERE id=?", System.currentTimeMillis(), key);
        return catalog.single(owner, key);
    }

    Progress progress(AuthUser actor, String key, String episodeId, JsonNode data) {
        return catalog.write(actor, () -> {
            // Refuse a late progress update after another account unshares or deletes the title.
            if (db.queryForList("""
                    SELECT id FROM media_series WHERE id=? AND (owner_id=? OR site_visible=TRUE) FOR UPDATE
                    """, String.class, id(key), actor.id()).isEmpty()) {
                throw missing();
            }
            catalog.episode(actor.id(), key, episodeId);
            db.update("DELETE FROM media_progress WHERE viewer_id=? AND episode_id=?", actor.id(), episodeId);
            if (data == null) return null;
            double duration = seconds(data, "duration");
            double position = seconds(data, "position");
            if (duration > 0) position = Math.min(position, duration);
            boolean finished = flag(data, "finished", false);
            long now = System.currentTimeMillis();
            db.update("""
                    INSERT INTO media_progress
                    (viewer_id,episode_id,position_seconds,duration_seconds,finished,updated_ms) VALUES (?,?,?,?,?,?)
                    """, actor.id(), episodeId, position, duration, finished, now);
            return new Progress(position, duration, finished, now);
        });
    }

    Bookmark bookmark(AuthUser actor, JsonNode data) {
        String url = bookmarkUrl(data);
        return catalog.write(actor, () -> {
            List<Bookmark> all = catalog.bookmarks(actor.id());
            for (Bookmark current : all) if (url.equals(current.url())) return current;
            if (all.size() >= 500) throw new AuthException(409, "每位用户最多可保留 500 条来源书签");
            Bookmark item = new Bookmark(newId(), text(data, "title", "", 200, true), url,
                    text(data, "source", "", 100, false), description(data, ""), System.currentTimeMillis(),
                    text(data, "license", "", 200, false));
            db.update("""
                    INSERT INTO media_bookmarks
                    (id,viewer_id,title,resource_url,source_label,description,created_ms,source_license)
                    VALUES (?,?,?,?,?,?,?,?)
                    """, item.id(), actor.id(), item.title(), item.url(), item.source(), item.description(),
                    item.createdAt(), item.license());
            return item;
        });
    }

    boolean removeBookmark(AuthUser actor, String bookmarkId) {
        return catalog.write(actor, () -> {
            int deleted = db.update("DELETE FROM media_bookmarks WHERE id=? AND viewer_id=?", id(bookmarkId), actor.id());
            if (deleted == 0) throw missing();
            return true;
        });
    }
}
