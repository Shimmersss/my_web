package com.web.backen.discovery;

import com.web.backen.auth.AuthException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.http.HttpTimeoutException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import static java.nio.charset.StandardCharsets.UTF_8;

/** A search hit belongs to one account. A URL alone never grants permission to use it. */
@Service
public class DiscoveryVideos {
    private static final long LIFETIME = 6 * 60 * 60 * 1000L;
    private static final int PROBE = 128;
    private final boolean enabled;
    private final DiscoveryHttp http;
    private final DiscoveryLimits limits;
    private final VideoPrefixes prefixes = new VideoPrefixes(System::nanoTime);
    private final Map<String, Hit> results = new LinkedHashMap<>(128, .75f, true);
    private final Map<Selection, Asset> assets = new LinkedHashMap<>(64, .75f, true);

    public record Info(String sourceId, String title, String name, String url, String credit, String license,
                       String quality, boolean compact, long bytes, double duration, String mime, String revision) {}
    public record Preview(Info video, String streamUrl) {}
    public record Chunk(Info info, byte[] data, int reusedBytes) {}
    private record Hit(long owner, String sourceId, long until) {}
    private record Selection(long owner, String sourceId, boolean compact) {}
    private record Asset(VideoOrigin origin, String version, Info info, long until) {}

    DiscoveryVideos(DiscoveryHttp http, DiscoveryLimits limits,
                    @Value("${media.discovery-video:${MEDIA_DISCOVERY_VIDEO:false}}") boolean enabled) {
        this.enabled = enabled;
        this.http = http;
        this.limits = limits;
    }

    public boolean enabled() { return enabled; }

    @Scheduled(fixedDelay = 60_000)
    void expire() {
        prefixes.expire();
        long now = System.currentTimeMillis();
        synchronized (this) {
            results.values().removeIf(hit -> hit.until() <= now);
            assets.values().removeIf(asset -> asset.until() <= now);
        }
    }

    synchronized String register(long owner, DiscoveryProviders.Entry entry) {
        if (!enabled || !VideoOrigin.candidate(entry)) return null;
        String key = UUID.randomUUID().toString();
        results.put(key, new Hit(owner, entry.id(), System.currentTimeMillis() + LIFETIME));
        if (results.size() > 2048) results.remove(results.keySet().iterator().next());
        return key;
    }

    private synchronized Selection selection(long owner, String key, boolean compact) {
        Hit hit = results.get(key);
        if (!enabled || hit == null || hit.owner() != owner || hit.until() <= System.currentTimeMillis()) {
            throw new AuthException(404, "片源已失效，请重新搜索");
        }
        return new Selection(owner, hit.sourceId(), compact);
    }

    private synchronized Asset existing(Selection selection) {
        Asset cached = assets.get(selection);
        return cached != null && cached.until() > System.currentTimeMillis() ? cached : null;
    }

    private synchronized void remember(Selection selection, Asset asset) {
        assets.put(selection, asset);
        if (assets.size() > 256) assets.remove(assets.keySet().iterator().next());
    }

    private synchronized void forget(Selection selection, Asset asset) {
        assets.remove(selection, asset);
    }

    private static String revision(VideoOrigin origin, long bytes, String tag) {
        try {
            String identity = origin.page() + "\n" + origin.file().getRawPath() + "\n" + origin.mime() + "\n" + bytes + "\n" + tag;
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(identity.getBytes(UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static void validateHeader(String mime, byte[] data) {
        if (data.length != PROBE) throw VideoOrigin.unavailable();
        boolean valid = mime.equals("video/mp4")
                ? data[4] == 'f' && data[5] == 't' && data[6] == 'y' && data[7] == 'p'
                : data[0] == 0x1a && data[1] == 0x45 && data[2] == (byte) 0xdf && data[3] == (byte) 0xa3;
        if (!valid) throw VideoOrigin.unavailable();
    }

    private Asset resolve(Selection choice) {
        if (!enabled) throw new AuthException(404, "本机视频来源未启用");
        Asset cached = existing(choice);
        if (cached != null) return cached;
        limits.probe(choice.owner());
        try {
            VideoOrigin origin = VideoOrigin.resolve(http, choice.sourceId(), choice.compact());
            try (VideoBody body = http.video(origin, 0, PROBE - 1, 0, null)) {
                ByteArrayOutputStream prefix = new ByteArrayOutputStream(PROBE);
                body.transfer(prefix);
                validateHeader(origin.mime(), prefix.toByteArray());
                String version = revision(origin, body.size(), body.version());
                Info info = new Info(choice.sourceId(), origin.title(), origin.name(), origin.page(), origin.credit(),
                        origin.license(), origin.quality(), choice.compact(), body.size(), origin.duration(), origin.mime(), version);
                Asset asset = new Asset(origin, body.version(), info, System.currentTimeMillis() + LIFETIME);
                remember(choice, asset);
                return asset;
            }
        } catch (HttpTimeoutException timeout) {
            throw new AuthException(504, "片源响应较慢，请稍后重试");
        } catch (IOException | IllegalArgumentException unavailable) {
            throw new AuthException(502, "片源暂时不可用，请重试或前往来源页");
        }
    }

    public Preview preview(long owner, String key, boolean compact) {
        Info info = resolve(selection(owner, key, compact)).info();
        return new Preview(info, "/api/media/discover/videos/" + key + "/stream?compact=" + compact + "&v=" + info.revision());
    }

    private static Asset checked(Asset asset, String revision) {
        if (asset == null || !asset.info().revision().equals(revision)) {
            throw new AuthException(409, "片源版本已变动或失效，请重新选择视频");
        }
        return asset;
    }

    public Info selected(long owner, String key, boolean compact, String revision) {
        return checked(existing(selection(owner, key, compact)), revision).info();
    }

    public Info forStream(long owner, String key, boolean compact, String revision) {
        // A transient upstream failure discards the origin. Re-probe on retry, binding to the original version.
        return checked(resolve(selection(owner, key, compact)), revision).info();
    }

    /** Check upstream headers before committing the servlet response. Cancel immediately on a seek. */
    public void stream(long owner, String key, Info info, long start, long end, Sink sink) throws IOException {
        Selection choice = selection(owner, key, info.compact());
        Asset asset = checked(existing(choice), info.revision());
        limits.range(owner);
        byte[] prefix = prefixes.read(owner, info.revision(), start, end - start + 1);
        long next = start + (prefix == null ? 0 : prefix.length);
        if (next > end) {
            sink.open().write(prefix);
            return;
        }
        try (VideoBody body = open(choice, asset, next, end)) {
            OutputStream output = sink.open();
            if (prefix != null) output.write(prefix);
            body.transfer(prefixes.capture(owner, info.revision(), next, output));
        }
    }

    @FunctionalInterface public interface Sink { OutputStream open() throws IOException; }

    private VideoBody open(Selection choice, Asset asset, long start, long end) {
        try {
            return http.video(asset.origin(), start, end, asset.info().bytes(), asset.version());
        } catch (IOException failure) {
            forget(choice, asset);
            throw new AuthException(502, "片源响应中断或文件已更新，请重试");
        }
    }

    /** Only invoked for an existing, owner-scoped cache reservation loaded from SQL. */
    public Chunk chunk(long owner, String sourceId, boolean compact, String revision, long offset, int count) {
        Selection choice = new Selection(owner, sourceId, compact);
        Asset asset = checked(resolve(choice), revision);
        if (offset < 0 || count < 1 || count > 4 * 1024 * 1024 || offset > asset.info().bytes() - count) {
            throw new AuthException(409, "缓存进度已变化，请刷新片库");
        }
        limits.range(owner);
        byte[] prefix = prefixes.read(owner, revision, offset, count);
        if (prefix != null && prefix.length == count) return new Chunk(asset.info(), prefix, count);
        int available = prefix == null ? 0 : prefix.length;
        try (VideoBody body = open(choice, asset, offset + available, offset + count - 1)) {
            byte[] bytes = prefix == null ? new byte[count] : java.util.Arrays.copyOf(prefix, count);
            body.read(bytes, available);
            return new Chunk(asset.info(), bytes, available);
        } catch (IOException interrupted) {
            throw new AuthException(502, "未能完整读取分段，已保留缓存进度");
        }
    }
}
