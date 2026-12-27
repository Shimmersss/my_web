package com.web.backen.media;

import java.util.HashMap;
import java.util.Map;

/** Keep a slow client from monopolizing the whole site's media transfer capacity. */
final class MediaSlots {
    private final Map<Long, Integer> active = new HashMap<>();
    private final int perUser;
    private final int total;
    private int used;

    MediaSlots(int perUser, int total) {
        this.perUser = perUser;
        this.total = total;
    }

    synchronized boolean acquire(long viewer) {
        int current = active.getOrDefault(viewer, 0);
        if (current >= perUser || used >= total) return false;
        active.put(viewer, current + 1);
        used++;
        return true;
    }

    synchronized void release(long viewer) {
        int current = active.getOrDefault(viewer, 0);
        if (current == 0) throw new IllegalStateException("媒体传输计数无效");
        if (current == 1) active.remove(viewer);
        else active.put(viewer, current - 1);
        used--;
    }
}
