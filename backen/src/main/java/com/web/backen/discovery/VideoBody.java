package com.web.backen.discovery;

import java.io.IOException;
import java.io.OutputStream;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** One upstream buffer in flight. A slow browser cannot cause unbounded reads into the Java heap. */
final class VideoBody implements HttpResponse.BodySubscriber<VideoBody>, AutoCloseable {
    private static final Pattern RANGE = Pattern.compile("bytes ([0-9]{1,12})-([0-9]{1,12})/([0-9]{1,12})");
    private static final Object EOF = new Object();
    private static final Object ERROR = new Object();
    private final ArrayBlockingQueue<Object> ready = new ArrayBlockingQueue<>(2);
    private final CompletableFuture<VideoBody> headers = new CompletableFuture<>();
    private final boolean valid;
    private final long expected;
    private final String tag;
    private final long size;
    private volatile Flow.Subscription subscription;

    VideoBody(HttpResponse.ResponseInfo response, VideoOrigin origin, long start, long end,
              long total, String version) {
        var h = response.headers();
        expected = end - start + 1;
        String mime = h.firstValue("Content-Type").orElse("").split(";", 2)[0].strip();
        tag = h.firstValue("ETag").orElse("");
        Matcher range = RANGE.matcher(h.firstValue("Content-Range").orElse(""));
        size = range.matches() ? Long.parseLong(range.group(3)) : 0;
        // Wikimedia sends an unquoted 32-hex entity tag. Require an exact match on every response.
        boolean strong = tag.matches("\"[!#-~]{1,160}\"")
                || ("upload.wikimedia.org".equals(origin.file().getHost()) && tag.matches("[0-9a-f]{32}"));
        valid = response.statusCode() == 206 && size > end
                && Long.parseLong(range.group(1)) == start && Long.parseLong(range.group(2)) == end
                && (total == 0 || total == size) && (origin.size() == 0 || origin.size() == size)
                && strong && (version == null || version.equals(tag)) && origin.mime().equalsIgnoreCase(mime)
                && h.firstValue("Content-Length").orElse("").equals(Long.toString(expected))
                && h.firstValue("Content-Encoding").orElse("identity").equalsIgnoreCase("identity");
    }

    long size() { return size; }
    String version() { return tag; }

    @Override public CompletionStage<VideoBody> getBody() { return headers; }
    @Override public void onSubscribe(Flow.Subscription source) {
        subscription = source;
        if (!valid || !headers.complete(this)) {
            headers.completeExceptionally(new IOException("视频分段或版本不一致"));
            source.cancel();
        }
    }
    @Override public void onNext(List<ByteBuffer> buffers) { ready.add(buffers); }
    @Override public void onError(Throwable failure) {
        headers.completeExceptionally(new IOException());
        ready.offer(ERROR);
    }
    @Override public void onComplete() { ready.offer(EOF); }
    @Override public void close() {
        Flow.Subscription source = subscription;
        if (source != null) source.cancel();
    }

    void read(byte[] target, int offset) throws IOException {
        if (target.length - offset != expected) throw new IOException();
        consume(null, target, offset);
    }

    void transfer(OutputStream output) throws IOException {
        consume(output, new byte[(int) Math.min(64 * 1024, expected)], 0);
    }

    private void consume(OutputStream output, byte[] buffer, int offset) throws IOException {
        long sent = 0;
        try {
            while (true) {
                subscription.request(1);
                Object next = ready.poll(15, TimeUnit.SECONDS);
                if (next == null) throw new HttpTimeoutException("等待视频分段超时");
                if (next == EOF && sent == expected) return;
                if (!(next instanceof List<?> buffers)) throw new IOException();
                for (Object part : buffers) {
                    ByteBuffer bytes = (ByteBuffer) part;
                    if (bytes.remaining() > expected - sent) throw new IOException();
                    if (output == null) {
                        int count = bytes.remaining();
                        bytes.get(buffer, offset + (int) sent, count);
                        sent += count;
                        continue;
                    }
                    while (bytes.hasRemaining()) {
                        int count = Math.min(bytes.remaining(), buffer.length);
                        bytes.get(buffer, 0, count);
                        output.write(buffer, 0, count);
                        sent += count;
                    }
                }
            }
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            throw new IOException();
        }
    }
}
