package com.web.backen.discovery;

import com.web.backen.auth.AuthException;
import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.Map;

/** Bounded, rolling per-account and service-wide windows for a single application server. */
@Component
class DiscoveryLimits {
    private final Gate searches = new Gate(18, 90);
    private final Gate probes = new Gate(24, 90);
    private final Gate ranges = new Gate(240, 720);
    private final Gate images = new Gate(120, 480);
    private final Map<DiscoverySource, ArrayDeque<Long>> networks = new LinkedHashMap<>();

    void search(long user) { searches.admit(user); }
    void probe(long user) { probes.admit(user); }
    void range(long user) { ranges.admit(user); }
    void image(long user) { images.admit(user); }

    synchronized boolean upstream(DiscoverySource source) {
        ArrayDeque<Long> window = networks.computeIfAbsent(source, ignored -> new ArrayDeque<>());
        long now = System.nanoTime();
        prune(window, now - 10_000_000_000L);
        if (window.size() >= 18) return false;
        window.addLast(now);
        return true;
    }

    private static void prune(ArrayDeque<Long> queue, long before) {
        while (!queue.isEmpty() && queue.getFirst() < before) queue.removeFirst();
    }

    private static final class Gate {
        private final int perUser;
        private final int total;
        private final ArrayDeque<Long> global = new ArrayDeque<>();
        private final Map<Long, ArrayDeque<Long>> users = new LinkedHashMap<>();

        Gate(int perUser, int total) {
            this.perUser = perUser;
            this.total = total;
        }

        synchronized void admit(long user) {
            long now = System.nanoTime();
            long before = now - 60_000_000_000L;
            prune(global, before);
            users.values().removeIf(w -> w.getLast() < before);
            if (global.size() >= total) throw new AuthException(429, "查询繁忙，请稍后重试");
            ArrayDeque<Long> window = users.computeIfAbsent(user, ignored -> new ArrayDeque<>());
            prune(window, before);
            if (window.size() >= perUser) throw new AuthException(429, "请求过于频繁，请稍后重试");
            window.addLast(now);
            global.addLast(now);
        }
    }
}
