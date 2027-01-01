package com.web.backen.media;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.Locale;
import java.util.Map;
import java.util.function.Supplier;

import static com.web.backen.media.MediaInput.invalid;

@RestController
@RequestMapping("/api/media")
class MediaController {
    private final AuthService auth;
    private final MediaCatalog catalog;
    private final MediaLibrary library;
    private final MediaUploads uploads;
    private final MediaStreaming streaming;
    private final ObjectReader reader;
    private final MediaSlots transfers = new MediaSlots(2, 6);

    MediaController(AuthService auth, MediaCatalog catalog, MediaLibrary library, MediaUploads uploads,
                    MediaStreaming streaming, ObjectMapper mapper) {
        this.auth = auth;
        this.catalog = catalog;
        this.library = library;
        this.uploads = uploads;
        this.streaming = streaming;
        this.reader = mapper.readerFor(JsonNode.class)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY);
    }

    /** Auth runs before the request body is read, including the first byte of a binary upload. */
    @ModelAttribute
    void authorize(HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        response.setHeader("X-Content-Type-Options", "nosniff");
        AuthUser actor = MediaAccess.user(auth, request);
        if (!"GET".equals(request.getMethod()) && !"HEAD".equals(request.getMethod())) auth.requireCsrf(request);
        request.setAttribute("mediaActor", actor);
    }

    @GetMapping("/library")
    Map<String, Object> library(@RequestAttribute AuthUser mediaActor) {
        return ok(catalog.library(mediaActor));
    }

    @PostMapping("/series")
    Map<String, Object> create(@RequestAttribute AuthUser mediaActor, HttpServletRequest req) {
        return ok(library.create(mediaActor, json(req)));
    }

    @PutMapping("/series/{key}")
    Map<String, Object> update(@RequestAttribute AuthUser mediaActor, @PathVariable String key, HttpServletRequest req) {
        return ok(library.edit(mediaActor, key, json(req)));
    }

    @DeleteMapping("/series/{key}")
    Map<String, Object> delete(@RequestAttribute AuthUser mediaActor, @PathVariable String key) {
        return ok(library.delete(mediaActor, key));
    }

    @PutMapping("/series/{key}/cover")
    Map<String, Object> cover(@RequestAttribute AuthUser mediaActor, @PathVariable String key, HttpServletRequest req) {
        return transfer(mediaActor, () -> library.cover(mediaActor, key, read(req, MediaFiles.COVER), mime(req)));
    }

    @DeleteMapping("/series/{key}/cover")
    Map<String, Object> discardCover(@RequestAttribute AuthUser mediaActor, @PathVariable String key) {
        return ok(library.cover(mediaActor, key, null, null));
    }

    @GetMapping("/series/{key}/cover")
    void image(@RequestAttribute AuthUser mediaActor, @PathVariable String key, HttpServletRequest req,
               HttpServletResponse res) {
        streaming.deliver(mediaActor.id(), () -> catalog.cover(mediaActor.id(), key),
                () -> catalog.coverVersion(mediaActor.id(), key), req, res);
    }

    @GetMapping("/series/{key}/episodes/{episodeId}/stream")
    void stream(@RequestAttribute AuthUser mediaActor, @PathVariable String key, @PathVariable String episodeId,
                HttpServletRequest req, HttpServletResponse res) {
        streaming.deliver(mediaActor.id(), () -> catalog.episode(mediaActor.id(), key, episodeId), req, res);
    }

    @PutMapping("/series/{key}/order")
    Map<String, Object> reorder(@RequestAttribute AuthUser mediaActor, @PathVariable String key, HttpServletRequest req) {
        return ok(library.reorder(mediaActor, key, json(req)));
    }

    @PutMapping("/series/{key}/episodes/{episodeId}")
    Map<String, Object> editEpisode(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                                    @PathVariable String episodeId, HttpServletRequest req) {
        return ok(library.editEpisode(mediaActor, key, episodeId, json(req)));
    }

    @DeleteMapping("/series/{key}/episodes/{episodeId}")
    Map<String, Object> removeEpisode(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                                      @PathVariable String episodeId) {
        return ok(library.deleteEpisode(mediaActor, key, episodeId));
    }

    @PutMapping("/series/{key}/episodes/{episodeId}/progress")
    Map<String, Object> progress(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                                 @PathVariable String episodeId, HttpServletRequest req) {
        return ok(library.progress(mediaActor, key, episodeId, json(req)));
    }

    @DeleteMapping("/series/{key}/episodes/{episodeId}/progress")
    Map<String, Object> clearProgress(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                                      @PathVariable String episodeId) {
        library.progress(mediaActor, key, episodeId, null);
        return ok(true);
    }

    @PostMapping("/series/{key}/uploads")
    Map<String, Object> begin(@RequestAttribute AuthUser mediaActor, @PathVariable String key, HttpServletRequest req) {
        return ok(uploads.begin(mediaActor, key, json(req)));
    }

    @GetMapping("/uploads/{uploadId}")
    Map<String, Object> upload(@RequestAttribute AuthUser mediaActor, @PathVariable String uploadId) {
        return ok(uploads.status(mediaActor, uploadId));
    }

    @PutMapping("/uploads/{uploadId}")
    Map<String, Object> append(@RequestAttribute AuthUser mediaActor, @PathVariable String uploadId,
                               @RequestParam long offset, HttpServletRequest req) {
        if (!"application/octet-stream".equals(mime(req))) throw invalid("请使用二进制分片上传");
        return transfer(mediaActor, () -> uploads.append(mediaActor, uploadId, offset, read(req, MediaFiles.CHUNK)));
    }

    @PostMapping("/uploads/{uploadId}/complete")
    Map<String, Object> complete(@RequestAttribute AuthUser mediaActor, @PathVariable String uploadId) {
        return ok(uploads.complete(mediaActor, uploadId));
    }

    @DeleteMapping("/uploads/{uploadId}")
    Map<String, Object> cancel(@RequestAttribute AuthUser mediaActor, @PathVariable String uploadId) {
        return ok(uploads.cancel(mediaActor, uploadId));
    }

    @PostMapping("/bookmarks")
    Map<String, Object> bookmark(@RequestAttribute AuthUser mediaActor, HttpServletRequest req) {
        return ok(library.bookmark(mediaActor, json(req)));
    }

    @DeleteMapping("/bookmarks/{bookmarkId}")
    Map<String, Object> unbookmark(@RequestAttribute AuthUser mediaActor, @PathVariable String bookmarkId) {
        return ok(library.removeBookmark(mediaActor, bookmarkId));
    }

    private Map<String, Object> transfer(AuthUser viewer, Supplier<Object> action) {
        if (!transfers.acquire(viewer.id())) throw new AuthException(429, "上传繁忙，请稍后重试");
        try {
            return ok(action.get());
        } finally {
            transfers.release(viewer.id());
        }
    }

    private JsonNode json(HttpServletRequest req) {
        if (!"application/json".equals(mime(req))) throw invalid("请使用 JSON 请求");
        byte[] payload = read(req, 64 * 1024);
        try {
            JsonNode body = reader.readValue(payload);
            if (!body.isObject()) throw invalid("需要 JSON 对象");
            return body;
        } catch (JsonProcessingException e) {
            throw invalid("JSON 内容无效");
        } catch (IOException e) {
            throw invalid("无法读取请求内容");
        }
    }

    private byte[] read(HttpServletRequest req, int limit) {
        if (req.getContentLengthLong() > limit) throw new AuthException(413, "请求内容超过大小限制");
        try {
            byte[] payload = req.getInputStream().readNBytes(limit + 1);
            if (payload.length > limit) throw new AuthException(413, "请求内容超过大小限制");
            if (req.getContentLengthLong() >= 0 && payload.length != req.getContentLengthLong()) {
                throw invalid("请求内容不完整");
            }
            // A slow connection can outlive the session (logout, password change or revocation).
            MediaAccess.user(auth, req);
            return payload;
        } catch (IOException e) {
            throw invalid("传输被中断，请检查网络");
        }
    }

    private static String mime(HttpServletRequest req) {
        String value = req.getContentType();
        return value == null ? "" : value.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
    }

    private static Map<String, Object> ok(Object result) {
        return Map.of("code", 200, "data", result);
    }
}
