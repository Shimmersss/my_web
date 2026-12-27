package com.web.backen.discovery;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static com.web.backen.discovery.DiscoverySource.*;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;

class DiscoveryHttpTest {
    @Test
    void onlyNamedHttpsDirectoriesAndExactThumbnailHostsAndPathsAreEligible() {
        for (DiscoverySource source : PUBLIC) {
            assertEquals("https", source.endpoint("q=test").getScheme());
            assertEquals(-1, source.endpoint("q=test").getPort());
            for (String disallowed : List.of(
                    "http://static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg",
                    "https://static.tvmaze.com.other.invalid/uploads/images/medium_portrait/1/2.jpg",
                    "https://example.invalid@static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg",
                    "https://static.tvmaze.com:8443/uploads/images/medium_portrait/1/2.jpg",
                    "https://static.tvmaze.com/uploads/images/medium_portrait/1/2.svg",
                    "https://archive.org/items/test",
                    "https://archive.org/services/img/..",
                    "https://images-assets.nasa.gov/video/foo/file.mp4",
                    "https://thumb.wikimedia.org/wikipedia/commons/thumb/%2e%2e/else.jpg",
                    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/35/%252e%252e/file.jpg",
                    "https://images-assets.nasa.gov/video/ID/something%2Ffoo~thumb.jpg",
                    "https://images-assets.nasa.gov:/video/ID/ID~thumb.jpg",
                    "https://127.0.0.1:8080/api/media/library",
                    "file:///image.jpg", "data:image/png;base64,abc", "//example.invalid/p.jpg")) {
                assertNull(source.thumbnail(disallowed));
            }
        }
        assertNull(DESKTOP.thumbnail("https://archive.org/services/img/show"));
        assertThrows(IllegalArgumentException.class, () -> DESKTOP.endpoint("q=test"));
        assertNotNull(BANGUMI.thumbnail("https://lain.bgm.tv/r/400/pic/cover/l/95/a1/1234_aB.jpg"));
        assertNotNull(COMMONS.thumbnail("https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/潮汐.webm/300px-潮汐.jpg"));
        assertNull(COMMONS.thumbnail("https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/ab.webm/ab.jpg?tag=value").getQuery());
        assertEquals("https://images-assets.nasa.gov/video/Blue%20Moon/ID~thumb.jpg",
                NASA.thumbnail("https://images-assets.nasa.gov/video/Blue Moon/ID~thumb.jpg").toString());
        assertNotNull(TVMAZE.thumbnail("https://static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg"));
        assertNotNull(ARCHIVE.thumbnail("https://archive.org/services/img/real_id"));
    }

    @Test
    void rejectsChunkedOverflowEvenWithoutContentLengthAndCancelsSubscription() throws Exception {
        var rejected = new AtomicBoolean();
        var sub = new Flow.Subscription() {
            @Override public void request(long n) { assertTrue(n > 0); }
            @Override public void cancel() { rejected.set(true); }
        };
        var body = new DiscoveryHttp.BoundedBytes(6);
        body.onSubscribe(sub);
        body.onNext(List.of(ByteBuffer.wrap(new byte[3]), ByteBuffer.wrap(new byte[3])));
        body.onNext(List.of(ByteBuffer.wrap(new byte[1])));
        body.onComplete();
        assertTrue(rejected.get());
        assertThrows(ExecutionException.class, () -> body.getBody().toCompletableFuture().get());
        var exact = new DiscoveryHttp.BoundedBytes(3);
        exact.onSubscribe(sub);
        exact.onNext(List.of(ByteBuffer.wrap(new byte[]{1}), ByteBuffer.wrap(new byte[]{2, 3})));
        exact.onComplete();
        assertArrayEquals(new byte[]{1, 2, 3}, exact.getBody().toCompletableFuture().get());
    }

    @Test
    void desktopUsesOnlyTheConfiguredLoopbackListAndRefusesRedirectsUnexpectedTypesAndOversizedReplies() throws Exception {
        var path = new AtomicReference<String>();
        var state = new AtomicReference<>("ok");
        var otherCalls = new AtomicInteger();
        var authOk = new AtomicBoolean();
        var token = UUID.randomUUID().toString();
        HttpServer local = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 4);
        local.createContext("/v1/resources", response -> {
            try (response) {
                path.set(response.getRequestMethod() + " " + response.getRequestURI().toASCIIString());
                authOk.set(("Bearer " + token).equals(response.getRequestHeaders().getFirst("Authorization")));
                response.getResponseHeaders().set("Content-Type", "application/json");
                switch (state.get()) {
                    case "redirect" -> {
                        response.getResponseHeaders().set("Location", "/blocked");
                        response.sendResponseHeaders(302, -1);
                    }
                    case "large" -> response.sendResponseHeaders(200, 3L * 1024 * 1024);
                    case "unavailable" -> response.sendResponseHeaders(503, -1);
                    case "extraJson" -> {
                        byte[] payload = "[] []".getBytes(UTF_8);
                        response.sendResponseHeaders(200, payload.length);
                        response.getResponseBody().write(payload);
                    }
                    case "wrongType" -> {
                        response.getResponseHeaders().set("Content-Type", "text/html");
                        response.sendResponseHeaders(200, -1);
                    }
                    default -> {
                        byte[] payload = "{\"ok\":true,\"data\":[]}".getBytes(UTF_8);
                        response.sendResponseHeaders(200, payload.length);
                        response.getResponseBody().write(payload);
                    }
                }
            }
        });
        local.createContext("/blocked", response -> {
            try (response) {
                otherCalls.incrementAndGet();
                response.sendResponseHeaders(200, -1);
            }
        });
        local.start();
        var mapper = new ObjectMapper();
        String port = Integer.toString(local.getAddress().getPort());
        var client = new DiscoveryHttp(mapper, port, token);
        try {
            assertTrue(client.hasDesktop());
            assertTrue(new DiscoveryProviders(client, mapper).fetch(DESKTOP, "本机关键词", 1).items().isEmpty());
            assertTrue(authOk.get());
            assertEquals("GET /v1/resources", path.get());
            for (String scenario : List.of("redirect", "large", "wrongType", "unavailable", "extraJson")) {
                state.set(scenario);
                assertThrows(IOException.class, client::desktop);
            }
            assertEquals(0, otherCalls.get());
            for (String invalid : List.of("0", "80", "70000", "http://other.invalid", "1234/other")) {
                var off = new DiscoveryHttp(mapper, invalid, token);
                try {
                    assertFalse(off.hasDesktop());
                    assertThrows(IOException.class, off::desktop);
                } finally { off.stop(); }
            }
            var off = new DiscoveryHttp(mapper, port, "");
            try { assertFalse(off.hasDesktop()); }
            finally { off.stop(); }
        } finally {
            client.stop();
            local.stop(0);
        }
    }

    @Test
    void stalledBodyIsTimedOutEvenAfterValidResponseHeaders() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 2);
        var finish = new CountDownLatch(1);
        var started = new AtomicBoolean();
        server.createContext("/v1/resources", response -> {
            try (response) {
                response.getResponseHeaders().set("Content-Type", "application/json");
                response.sendResponseHeaders(200, 0);
                response.getResponseBody().write('{');
                response.getResponseBody().flush();
                started.set(true);
                finish.await(8, TimeUnit.SECONDS);
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            }
        });
        server.start();
        var client = new DiscoveryHttp(new ObjectMapper(), Integer.toString(server.getAddress().getPort()),
                UUID.randomUUID().toString());
        try {
            long start = System.nanoTime();
            assertThrows(IOException.class, client::desktop);
            assertTrue(started.get());
            assertTrue(System.nanoTime() - start < TimeUnit.SECONDS.toNanos(6));
        } finally {
            finish.countDown();
            client.stop();
            server.stop(0);
        }
    }
}
