package com.web.backen.discovery;

import com.web.backen.auth.AuthException;
import com.web.backen.media.MediaFormats;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Semaphore;

/** Short-lived, viewer-scoped thumbnail handles. No arbitrary URL or token reaches the browser. */
@Component
class DiscoveryImages {
    private static final long TICKET_MS = 15 * 60_000;
    private static final int CACHE_BUDGET = 8 * 1024 * 1024;
    private final DiscoveryHttp http;
    private final DiscoveryLimits limits;
    private final Semaphore available = new Semaphore(12);
    private final Map<String, Ticket> tickets = new LinkedHashMap<>();
    private final Map<URI, Cached> cache = new LinkedHashMap<>(128, .75f, true);
    private int used;

    private record Ticket(long owner, DiscoverySource source, URI location, long until) {}
    private record Cached(DiscoveryHttp.Image image, long until) {}

    DiscoveryImages(DiscoveryHttp http, DiscoveryLimits limits) {
        this.http = http;
        this.limits = limits;
    }

    synchronized String register(long owner, DiscoveryProviders.Entry entry) {
        if (entry.thumbnail() == null || entry.source() == DiscoverySource.DESKTOP) return "";
        long now = System.currentTimeMillis();
        tickets.values().removeIf(ticket -> ticket.until() <= now);
        if (tickets.size() >= 2048) tickets.remove(tickets.keySet().iterator().next());
        String key = UUID.randomUUID().toString();
        tickets.put(key, new Ticket(owner, entry.source(), entry.thumbnail(), now + TICKET_MS));
        return "/api/media/discover/thumbnail/" + key;
    }

    DiscoveryHttp.Image load(long user, String handle) {
        Ticket ticket;
        synchronized (this) {
            ticket = tickets.get(handle);
            if (ticket == null || ticket.owner() != user || ticket.until() <= System.currentTimeMillis()) {
                throw missing();
            }
            limits.image(user);
            Cached hit = cache.get(ticket.location());
            if (hit != null && hit.until() > System.currentTimeMillis()) return hit.image();
        }
        if (!available.tryAcquire()) throw new AuthException(429, "缩略图请求较多，请稍后重试");
        try {
            DiscoveryHttp.Image image = http.image(ticket.source(), ticket.location());
            if (!image.mime().equals(MediaFormats.cover(image.bytes()))) throw missing();
            remember(ticket.location(), image);
            return image;
        } catch (IOException | AuthException invalid) {
            throw missing();
        } finally {
            available.release();
        }
    }

    private synchronized void remember(URI source, DiscoveryHttp.Image image) {
        Cached old = cache.put(source, new Cached(image, System.currentTimeMillis() + TICKET_MS));
        if (old != null) used -= old.image().bytes().length;
        used += image.bytes().length;
        while (used > CACHE_BUDGET || cache.size() > 256) {
            Cached removed = cache.remove(cache.keySet().iterator().next());
            used -= removed.image().bytes().length;
        }
    }

    private static AuthException missing() {
        return new AuthException(404, "缩略图不可用");
    }
}
