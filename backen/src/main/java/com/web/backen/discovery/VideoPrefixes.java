package com.web.backen.discovery;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.LongSupplier;

/** Reuse a recent, contiguous playback prefix for a seek or explicit cache. No read-ahead or disk writes. */
final class VideoPrefixes {
    static final int LIMIT = 4 * 1024 * 1024;
    private static final long LIFETIME = 90_000_000_000L;
    private record Key(long owner, String revision) {}
    private static final class Entry extends ByteArrayOutputStream {
        private long lastWrite;
        Entry() { super(64 * 1024); }
        byte[] part(int offset, int length) {
            return java.util.Arrays.copyOfRange(buf, offset, offset + length);
        }
    }
    private final Map<Key, Entry> recent = new LinkedHashMap<>(4, .75f, true);
    private final LongSupplier nanos;

    VideoPrefixes(LongSupplier nanos) { this.nanos = nanos; }

    synchronized void expire() {
        long now = nanos.getAsLong();
        recent.values().removeIf(entry -> now - entry.lastWrite >= LIFETIME);
    }

    synchronized byte[] read(long owner, String revision, long start, long count) {
        if (start >= LIMIT) return null;
        expire();
        Entry entry = recent.get(new Key(owner, revision));
        if (entry == null || entry.size() <= start) return null;
        return entry.part((int) start, (int) Math.min(count, entry.size() - start));
    }

    private synchronized void append(Key key, int start, byte[] bytes, int off, int len) {
        Entry entry = recent.get(key);
        if (entry == null) {
            if (start != 0) return;
            entry = new Entry();
            recent.put(key, entry);
            if (recent.size() > 4) recent.remove(recent.keySet().iterator().next());
        }
        int overlap = entry.size() - start;
        if (overlap < 0 || overlap >= len) return;
        entry.write(bytes, off + overlap, Math.min(len - overlap, LIMIT - entry.size()));
        entry.lastWrite = nanos.getAsLong();
    }

    OutputStream capture(long owner, String revision, long start, OutputStream target) {
        if (start >= LIMIT) return target;
        Key key = new Key(owner, revision);
        return new OutputStream() {
            long cursor = start;
            @Override public void write(int b) throws IOException { write(new byte[]{(byte) b}, 0, 1); }
            @Override public void write(byte[] bytes, int off, int len) throws IOException {
                target.write(bytes, off, len);
                if (cursor < LIMIT) append(key, (int) cursor, bytes, off, len);
                cursor += len;
            }
        };
    }
}
