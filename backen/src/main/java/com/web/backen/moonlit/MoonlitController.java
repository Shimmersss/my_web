package com.web.backen.moonlit;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/moonlit")
public class MoonlitController {
    private final MoonlitService service;
    private final AuthService auth;

    public MoonlitController(MoonlitService service, AuthService auth) {
        this.service = service;
        this.auth = auth;
    }

    @GetMapping("/state")
    public ResponseEntity<?> state(HttpServletRequest request) {
        return ok(service.state(owner(request)));
    }

    @GetMapping("/receipt")
    public ResponseEntity<?> receipt(@RequestParam String requestId, HttpServletRequest request) {
        return ok(service.receipt(owner(request), requestId));
    }

    @PostMapping("/draw")
    public ResponseEntity<?> draw(@RequestBody Map<String, Object> body,
            @RequestHeader(name = "X-Moonlit-Request-Id", required = false) String requestId,
            HttpServletRequest request) {
        auth.requireCsrf(request);
        long userId = owner(request);
        int count = integer(body.getOrDefault("count", 1));
        String method = String.valueOf(body.getOrDefault("method", ""));
        Integer price = body.containsKey("expectedPrice") ? integer(body.get("expectedPrice")) : null;
        // Only the legacy payload may omit the entire confirmation. A proxy dropping a header
        // must not turn a recoverable purchase into an untracked debit.
        boolean hasOwner = request.getHeader(MoonlitOwner.HEADER) != null;
        if ("credits".equals(method) && (hasOwner || price != null || requestId != null)
                && (!hasOwner || price == null || requestId == null || !body.containsKey("count"))) {
            throw new AuthException(400, "抽取确认信息不完整，请刷新页面");
        }
        return ok(service.draw(userId, method, count, requestId, price));
    }

    @PutMapping("/display")
    public ResponseEntity<?> display(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        auth.requireCsrf(request);
        service.setDisplay(owner(request), String.valueOf(body.getOrDefault("cardId", "")),
                integer(body.getOrDefault("theme", 0)));
        return ok(true);
    }

    // A shared browser may have changed accounts in another tab since the confirmation opened.
    private long owner(HttpServletRequest request) {
        return MoonlitOwner.check(request, auth.requireUser(request)).id();
    }

    private static int integer(Object value) {
        if (value instanceof Integer number) return number;
        throw new AuthException(400, "抽取参数应为整数");
    }

    private ResponseEntity<?> ok(Object data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("code", 200, "data", data));
    }
}
