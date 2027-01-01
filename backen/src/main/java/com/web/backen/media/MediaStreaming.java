package com.web.backen.media;

import com.web.backen.auth.AuthException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.web.backen.media.MediaModels.Asset;

/** Same-origin media delivery. Servlet threads never hold a SQL connection while waiting on a viewer. */
@Component
class MediaStreaming {
    private static final Pattern SPEC = Pattern.compile("(\\d*)-(\\d*)");
    private static final int BUFFER_SIZE = 64 * 1024;
    private static final String REVALIDATE = "private, no-cache, must-revalidate, no-transform";
    private final MediaFiles files;
    private final MediaSlots streams = new MediaSlots(8, 16);

    MediaStreaming(MediaFiles files) {
        this.files = files;
    }

    void deliver(long viewer, Supplier<Asset> lookup, HttpServletRequest request, HttpServletResponse response) {
        deliver(viewer, lookup, null, request, response);
    }

    void deliver(long viewer, Supplier<Asset> lookup, Supplier<String> coverVersion,
                 HttpServletRequest request, HttpServletResponse response) {
        if (!streams.acquire(viewer)) throw new AuthException(429, "正在播放的内容过多，请稍后重试");
        try {
            // A version probe uses the same access predicate as the full cover query.
            // Skip the SQL blob and metadata projection on a valid conditional hit.
            if (coverVersion != null && request.getHeader("If-None-Match") != null
                    && unchanged(request, response, tag(coverVersion.get()))) return;
            Asset asset = lookup.get();
            try (FileChannel file = asset.image() == null ? files.open(asset.id(), asset.bytes()) : null) {
                String etag = tag(asset.id());
                // Check authorization AND open/validate the immutable file first.
                // If-None-Match precedes Range, including an unsatisfiable range.
                if (unchanged(request, response, etag)) return;
                // RFC 9110 §14.2 defines Range only for GET. A stale If-Range needs a fresh full entity.
                boolean head = "HEAD".equals(request.getMethod());
                String ifRange = request.getHeader("If-Range");
                String range = head || (ifRange != null && !etag.equals(ifRange))
                        ? null : request.getHeader("Range");
                Slice slice = select(range, asset.bytes());
                if (slice == null) {
                    response.setHeader("Accept-Ranges", "bytes");
                    response.setStatus(416);
                    response.setHeader("Content-Range", "bytes */" + asset.bytes());
                    response.setContentLengthLong(0);
                    return;
                }
                headers(response, etag);
                if (file != null) response.setHeader("X-Accel-Buffering", "no");
                if (slice.partial()) {
                    response.setStatus(206);
                    response.setHeader("Content-Range", "bytes " + slice.start() + "-" + slice.end() + "/" + asset.bytes());
                }
                long count = slice.end() - slice.start() + 1;
                response.setContentType(asset.mime());
                response.setContentLengthLong(count);
                if (head) return;
                if (file == null) {
                    response.getOutputStream().write(asset.image(), Math.toIntExact(slice.start()), Math.toIntExact(count));
                } else {
                    transfer(file, response.getOutputStream(), slice.start(), count);
                }
            } catch (IOException closedOrUnavailable) {
                // A seek or page switch often closes the socket midway. Do not append JSON to a media stream.
                if (!response.isCommitted()) {
                    response.resetBuffer();
                    response.setHeader("Cache-Control", "private, no-store");
                    response.setStatus(503);
                    response.setContentLengthLong(0);
                }
            }
        } finally {
            streams.release(viewer);
        }
    }

    private static String tag(String id) {
        return "\"" + id + "\"";
    }

    private static void headers(HttpServletResponse response, String etag) {
        response.setHeader("Accept-Ranges", "bytes");
        response.setHeader("ETag", etag);
        response.setHeader("Cache-Control", REVALIDATE);
        response.addHeader("Vary", "Cookie, X-Media-Owner, X-Shimmer-Instance");
        response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
        response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        response.setHeader("Content-Disposition", "inline");
    }

    private static boolean unchanged(HttpServletRequest request, HttpServletResponse response, String etag) {
        if (request.getHeader("If-None-Match") == null) return false;
        HttpHeaders conditions = new HttpHeaders();
        request.getHeaders("If-None-Match").asIterator().forEachRemaining(value ->
                conditions.add(HttpHeaders.IF_NONE_MATCH, value));
        try {
            // Weak comparison for GET and HEAD, strong comparison for If-Range above.
            var candidates = conditions.getIfNoneMatch();
            if (!candidates.contains("*") && !candidates.contains(etag) && !candidates.contains("W/" + etag)) {
                return false;
            }
        } catch (IllegalArgumentException invalid) {
            return false;
        }
        headers(response, etag);
        response.setStatus(HttpServletResponse.SC_NOT_MODIFIED);
        return true;
    }

    private static void transfer(FileChannel channel, OutputStream output, long start, long remaining) throws IOException {
        ByteBuffer chunk = ByteBuffer.allocate((int) Math.min(BUFFER_SIZE, remaining));
        channel.position(start);
        while (remaining > 0) {
            chunk.clear().limit((int) Math.min(chunk.capacity(), remaining));
            int received = channel.read(chunk);
            if (received <= 0) throw new IOException("未读取到完整媒体数据");
            output.write(chunk.array(), 0, received);
            remaining -= received;
        }
    }

    record Slice(long start, long end, boolean partial) {}

    static Slice select(String range, long length) {
        if (length <= 0) return null;
        if (range == null || !range.regionMatches(true, 0, "bytes=", 0, 6)) return new Slice(0, length - 1, false);
        if (range.length() > 128) return null;
        Matcher m = SPEC.matcher(range.substring(6).trim());
        if (!m.matches()) return null;
        try {
            if (m.group(1).isEmpty()) {
                long last = Long.parseLong(m.group(2));
                return last == 0 ? null : new Slice(Math.max(0, length - last), length - 1, true);
            }
            long start = Long.parseLong(m.group(1));
            long end = m.group(2).isEmpty() ? length - 1 : Math.min(Long.parseLong(m.group(2)), length - 1);
            return start > end ? null : new Slice(start, end, true);
        } catch (NumberFormatException invalid) {
            return null;
        }
    }
}
