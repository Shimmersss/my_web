package com.web.backen.discovery;

import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import com.web.backen.media.MediaAccess;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/media/discover")
class DiscoveryController {
    private final AuthService auth;
    private final DiscoveryService service;
    private final DiscoveryImages images;

    DiscoveryController(AuthService auth, DiscoveryService service, DiscoveryImages images) {
        this.auth = auth;
        this.service = service;
        this.images = images;
    }

    @ModelAttribute
    void authorize(HttpServletRequest req, HttpServletResponse res) {
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        req.setAttribute("viewer", MediaAccess.user(auth, req));
    }

    @GetMapping("/sources")
    Map<String, Object> sources(@RequestAttribute AuthUser viewer) {
        return Map.of("code", 200, "data", Map.of("desktop", service.desktop(viewer), "video", service.videosEnabled()));
    }

    @GetMapping
    Map<String, Object> search(@RequestAttribute AuthUser viewer,
                               @RequestParam(defaultValue = "") String q,
                               @RequestParam(defaultValue = "all") String source,
                               @RequestParam(defaultValue = "1") int page) {
        return Map.of("code", 200, "data", service.search(viewer, q, source, page));
    }

    @GetMapping("/thumbnail/{key}")
    ResponseEntity<byte[]> image(@RequestAttribute AuthUser viewer, @PathVariable String key) {
        DiscoveryHttp.Image image = images.load(viewer.id(), key);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(image.mime()))
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .contentLength(image.bytes().length)
                .body(image.bytes());
    }

    @GetMapping("/episodes")
    Map<String, Object> episodes(@RequestAttribute AuthUser viewer,
                                 @RequestParam MultiValueMap<String, String> parameters) {
        return Map.of("code", 200, "data", service.episodes(viewer, DiscoveryEpisodes.Request.parse(parameters)));
    }
}
