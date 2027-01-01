package com.web.backen.discovery;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.ProxySelector;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.*;

import static java.nio.charset.StandardCharsets.UTF_8;

/** No redirects, no ambient browser cookies, and no inherited proxy for a private loopback credential. */
@Component
class DiscoveryHttp {
    static final int IMAGE_LIMIT = 512 * 1024;
    private static final int JSON_LIMIT = 1024 * 1024;
    private static final int DESKTOP_LIMIT = 2 * 1024 * 1024;
    private static final String AGENT = "Shimmersss/ShimmerMedia/1.0 (https://github.com/Shimmersss/my_web)";
    private final ObjectReader reader;
    private final URI desktop;
    private final String desktopToken;
    private final ExecutorService transport = Executors.newFixedThreadPool(4, r -> {
        Thread worker = new Thread(r, "media-catalog-http");
        worker.setDaemon(true);
        return worker;
    });
    private final HttpClient client = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofMillis(5000))
            .followRedirects(HttpClient.Redirect.NEVER)
            .proxy(ProxySelector.of(null))
            .executor(transport)
            .build();

    DiscoveryHttp(ObjectMapper mapper,
                  @Value("${media.desktop.port:${MEDIA_DESKTOP_PORT:}}") String port,
                  @Value("${media.desktop.token:${MEDIA_DESKTOP_TOKEN:}}") String token) {
        this.reader = mapper.readerFor(JsonNode.class)
                .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
        int number = port.matches("[1-9][0-9]{3,4}") ? Integer.parseInt(port) : 0;
        boolean configured = number >= 1024 && number <= 65535 && token.matches("[!-~]{8,512}");
        this.desktop = configured ? URI.create("http://127.0.0.1:" + number + "/v1/resources") : null;
        this.desktopToken = configured ? token : "";
    }

    boolean hasDesktop() {
        return desktop != null;
    }

    JsonNode desktop() throws IOException {
        if (!hasDesktop()) throw new IOException();
        HttpRequest.Builder request = HttpRequest.newBuilder(desktop)
                .header("Authorization", "Bearer " + desktopToken).GET();
        return reader.readValue(exchange(request, false, DESKTOP_LIMIT, 2500).body());
    }

    JsonNode query(DiscoverySource source, String parameters, String jsonBody) throws IOException {
        HttpRequest.Builder request = HttpRequest.newBuilder(source.endpoint(parameters));
        if (source == DiscoverySource.BANGUMI) {
            request.header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(jsonBody, UTF_8));
        } else {
            request.GET();
        }
        return reader.readValue(exchange(request, false, JSON_LIMIT, 7200).body());
    }

    JsonNode videoMetadata(URI endpoint) throws IOException {
        return reader.readValue(exchange(HttpRequest.newBuilder(endpoint).GET(), false, JSON_LIMIT, 9500).body());
    }

    VideoBody video(VideoOrigin origin, long start, long end, long size, String version) throws IOException {
        HttpRequest.Builder request = HttpRequest.newBuilder(origin.file()).GET()
                .header("User-Agent", AGENT).header("Accept", origin.mime())
                .header("Accept-Encoding", "identity").header("Range", "bytes=" + start + "-" + end)
                .timeout(Duration.ofSeconds(12));
        if (version != null && version.startsWith("\"")) request.header("If-Range", version);
        try {
            return client.send(request.build(), response ->
                    new VideoBody(response, origin, start, end, size, version)).body();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IOException();
        }
    }

    JsonNode episodes(DiscoveryEpisodes.Request request) throws IOException {
        byte[] bytes = exchange(HttpRequest.newBuilder(request.endpoint()).GET(), false, JSON_LIMIT, 7200).body();
        return reader.with(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS).readValue(bytes);
    }

    record Image(String mime, byte[] bytes) {}

    Image image(DiscoverySource source, URI link) throws IOException {
        if (link == null || !link.equals(source.thumbnail(link.toASCIIString()))) throw new IOException();
        HttpResponse<byte[]> response = exchange(HttpRequest.newBuilder(link).GET(), true, IMAGE_LIMIT, 9600);
        return new Image(mime(response.headers()), response.body());
    }

    private static String mime(java.net.http.HttpHeaders headers) {
        return headers.firstValue("Content-Type").orElse("").split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
    }

    private HttpResponse<byte[]> exchange(HttpRequest.Builder builder, boolean image, int limit, int millis) throws IOException {
        HttpRequest request = builder
                .header("Accept", image ? "image/jpeg, image/png, image/webp" : "application/json")
                .header("User-Agent", AGENT)
                .timeout(Duration.ofMillis(millis))
                .build();
        CompletableFuture<HttpResponse<byte[]>> task = client.sendAsync(request, info -> {
            String type = mime(info.headers());
            boolean validType = image ? List.of("image/jpeg", "image/png", "image/webp").contains(type)
                    : "application/json".equals(type) || type.endsWith("+json");
            boolean ok = info.statusCode() == 200 && validType
                    && info.headers().firstValueAsLong("Content-Length").orElse(0) <= limit;
            return new BoundedBytes(ok ? limit : 0);
        });
        try {
            return task.get(millis + 200L, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            task.cancel(true);
            Thread.currentThread().interrupt();
            throw new IOException();
        } catch (TimeoutException | ExecutionException | CancellationException e) {
            task.cancel(true);
            if (e instanceof TimeoutException || e.getCause() instanceof HttpTimeoutException) {
                throw new HttpTimeoutException("目录请求超时");
            }
            throw new IOException();
        }
    }

    @PreDestroy
    void stop() {
        transport.shutdownNow();
    }

    /** The body cap also applies when Content-Length is absent or incorrect. */
    static final class BoundedBytes implements HttpResponse.BodySubscriber<byte[]> {
        private final CompletableFuture<byte[]> body = new CompletableFuture<>();
        private final ByteArrayOutputStream storage = new ByteArrayOutputStream();
        private final int limit;
        private Flow.Subscription subscription;

        BoundedBytes(int limit) { this.limit = limit; }
        @Override public CompletionStage<byte[]> getBody() { return body; }

        @Override public void onSubscribe(Flow.Subscription incoming) {
            subscription = incoming;
            if (limit <= 0) reject();
            else incoming.request(1);
        }

        private void reject() {
            body.completeExceptionally(new IOException());
            subscription.cancel();
        }

        @Override public void onNext(List<ByteBuffer> buffers) {
            if (body.isDone()) return;
            for (ByteBuffer part : buffers) {
                if (part.remaining() > limit - storage.size()) {
                    reject();
                    return;
                }
                byte[] bytes = new byte[part.remaining()];
                part.get(bytes);
                storage.writeBytes(bytes);
            }
            subscription.request(1);
        }

        @Override public void onError(Throwable t) {
            body.completeExceptionally(new IOException());
        }

        @Override public void onComplete() {
            if (!body.isDone()) body.complete(storage.toByteArray());
        }
    }
}
