package com.web.backen.media;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import com.web.backen.discovery.DiscoveryVideos;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.Map;
import java.util.function.Supplier;

@RestController
@RequestMapping("/api/media/discover/videos")
class MediaVideoController {
    private final AuthService auth;
    private final DiscoveryVideos videos;
    private final MediaVideoCopies copies;
    private final MediaSlots streams = new MediaSlots(3, 6);
    private final MediaSlots downloads = new MediaSlots(1, 2);

    MediaVideoController(AuthService auth, DiscoveryVideos videos, MediaVideoCopies copies) {
        this.auth = auth;
        this.videos = videos;
        this.copies = copies;
    }

    @ModelAttribute
    void authorize(HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "private, no-store");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        AuthUser actor = MediaAccess.user(auth, request);
        if (!videos.enabled()) throw MediaInput.missing();
        if (!"GET".equals(request.getMethod()) && !"HEAD".equals(request.getMethod())) auth.requireCsrf(request);
        request.setAttribute("mediaActor", actor);
    }

    @GetMapping("/{key}")
    Map<String, Object> preview(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                                @RequestParam(defaultValue = "false") boolean compact) {
        return limited(streams, mediaActor.id(), () -> videos.preview(mediaActor.id(), key, compact));
    }

    @GetMapping("/{key}/stream")
    void stream(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                @RequestParam(defaultValue = "false") boolean compact, @RequestParam String v,
                HttpServletRequest request, HttpServletResponse response) {
        long viewer = mediaActor.id();
        if (!streams.acquire(viewer)) throw busy();
        try {
            var info = videos.forStream(viewer, key, compact, v);
            String tag = "\"" + info.revision() + "\"";
            String condition = request.getHeader("If-Range");
            boolean head = request.getMethod().equals("HEAD");
            String range = head || (condition != null && !tag.equals(condition)) ? null : request.getHeader("Range");
            var slice = MediaStreaming.select(range, info.bytes());
            response.setHeader("Accept-Ranges", "bytes");
            if (slice == null) {
                response.setHeader("Content-Range", "bytes */" + info.bytes());
                response.setStatus(416);
                response.setContentLengthLong(0);
                return;
            }
            if (head) {
                headers(response, info, slice, tag);
                return;
            }
            videos.stream(viewer, key, info, slice.start(), slice.end(), () -> {
                MediaAccess.user(auth, request);
                headers(response, info, slice, tag);
                return response.getOutputStream();
            });
        } catch (IOException disconnected) {
            // A seek closes the previous socket. Never append a JSON error to a video response.
            if (!response.isCommitted()) {
                response.resetBuffer();
                response.setStatus(502);
                response.setContentLengthLong(0);
            }
        } finally {
            streams.release(viewer);
        }
    }

    private void headers(HttpServletResponse response, DiscoveryVideos.Info info, MediaStreaming.Slice slice, String tag) {
        response.setHeader("ETag", tag);
        response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        response.setHeader("Content-Disposition", "inline");
        response.setHeader("X-Accel-Buffering", "no");
        if (slice.partial()) {
            response.setStatus(206);
            response.setHeader("Content-Range", "bytes " + slice.start() + "-" + slice.end() + "/" + info.bytes());
        }
        response.setContentType(info.mime());
        response.setContentLengthLong(slice.end() - slice.start() + 1);
    }

    @PostMapping("/{key}/cache")
    Map<String, Object> begin(@RequestAttribute AuthUser mediaActor, @PathVariable String key,
                              @RequestParam(defaultValue = "false") boolean compact, @RequestParam String v) {
        return ok(copies.begin(mediaActor, videos.selected(mediaActor.id(), key, compact, v)));
    }

    @PostMapping("/cache/{id}/next")
    Map<String, Object> next(@RequestAttribute AuthUser mediaActor, @PathVariable String id,
                             @RequestParam long offset, HttpServletRequest request) {
        return limited(downloads, mediaActor.id(), () -> copies.next(mediaActor, id, offset,
                () -> MediaAccess.user(auth, request)));
    }

    @DeleteMapping("/cache/{id}")
    Map<String, Object> cancel(@RequestAttribute AuthUser mediaActor, @PathVariable String id) {
        return ok(copies.cancel(mediaActor, id));
    }

    private Map<String, Object> limited(MediaSlots slots, long user, Supplier<Object> operation) {
        if (!slots.acquire(user)) throw busy();
        try {
            return ok(operation.get());
        } finally {
            slots.release(user);
        }
    }

    private AuthException busy() { return new AuthException(429, "正在传输其他视频，请稍后重试"); }
    private Map<String, Object> ok(Object value) { return Map.of("code", 200, "data", value); }
}
