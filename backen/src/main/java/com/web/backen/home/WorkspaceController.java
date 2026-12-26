package com.web.backen.home;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.imagegen.ImageGenerationService;
import com.web.backen.ppt.PptGenerationService;
import com.web.backen.translate.TranslationService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/** Personal history only. The existing tool endpoints still own downloads, previews and actions. */
@RestController
@RequestMapping("/api/workspace")
public class WorkspaceController {
    private final AuthService auth;
    private final RuntimeConfigService config;
    private final TranslationService translations;
    private final PptGenerationService presentations;
    private final ImageGenerationService images;

    public WorkspaceController(AuthService auth, RuntimeConfigService config, TranslationService translations,
                               PptGenerationService presentations, ImageGenerationService images) {
        this.auth = auth;
        this.config = config;
        this.translations = translations;
        this.presentations = presentations;
        this.images = images;
    }

    // Never serialize a session or a raw module summary here. Both may contain private fields.
    record Task(String feature, String taskId, String title, String status, long updatedAt, Integer progress) {}

    @GetMapping("/tasks")
    public ResponseEntity<?> tasks(HttpServletRequest request) {
        AuthUser owner;
        try {
            owner = auth.requireUser(request);
        } catch (AuthException error) {
            return ResponseEntity.status(error.getStatus()).cacheControl(CacheControl.noStore())
                    .body(Map.of("code", error.getStatus(), "message", error.getMessage()));
        }
        List<String> paused = config.pausedFeatures();
        List<Task> result = new ArrayList<>();
        // Root sees a global recent list in each tool. Keep only this account's work here.
        if (visible("Translate", paused, owner)) {
            translations.getRecentSessions(owner).stream()
                    .filter(t -> t.getUserId() == owner.id() && !"preview".equals(t.getStatus()))
                    .forEach(t -> result.add(new Task("Translate", t.getTaskId(), filename(t.getFileName(), "论文翻译"),
                            t.getStatus(), t.getUpdatedAt(), percent(t.getProgress()))));
        }
        if (visible("Contact", paused, owner)) {
            presentations.getRecentSessions(owner, null).stream()
                    .filter(t -> t.getUserId() == owner.id())
                    .forEach(t -> result.add(new Task("Contact", t.getTaskId(),
                            filename(t.getPaperFileName(), "html".equals(t.getOutputFormat()) ? "网页演示" : "PPTX 演示"),
                            t.getStatus(), t.getUpdatedAt(), percent(t.getProgress()))));
        }
        if (visible("ImageGenerate", paused, owner)) {
            images.recent(owner).stream().filter(t -> t.getUserId() == owner.id())
                    .forEach(t -> result.add(new Task("ImageGenerate", t.getTaskId(),
                            "EDIT".equals(t.getMode()) ? "参考图编辑" : "文字生图",
                            t.getStatus(), t.getUpdatedAt(), null)));
        }
        result.sort(Comparator.comparingLong(Task::updatedAt).reversed().thenComparing(Task::taskId));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("code", 200, "data", result));
    }

    private boolean visible(String feature, List<String> paused, AuthUser user) {
        if (paused.contains(feature)) return false;
        String level = config.visibilityLevel(feature);
        return "PUBLIC".equals(level) || "USER".equals(level) || ("ROOT".equals(level) && user.isRoot());
    }

    private static int percent(double value) {
        return (int) Math.round(Math.min(100, Math.max(0, value)));
    }

    private static String filename(String raw, String fallback) {
        if (raw == null) return fallback;
        String name = raw.substring(Math.max(raw.lastIndexOf('/'), raw.lastIndexOf('\\')) + 1)
                .replaceAll("[\\p{Cc}\\p{Cf}]", "").strip();
        if (name.isBlank()) return fallback;
        return name.codePointCount(0, name.length()) > 100 ? name.substring(0, name.offsetByCodePoints(0, 99)) + "…" : name;
    }
}
