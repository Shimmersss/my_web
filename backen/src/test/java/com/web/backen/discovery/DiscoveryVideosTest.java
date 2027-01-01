package com.web.backen.discovery;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.web.backen.auth.AuthException;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpHeaders;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Flow;
import java.util.concurrent.atomic.AtomicBoolean;

import static com.web.backen.discovery.DiscoverySource.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class DiscoveryVideosTest {
    private final ObjectMapper json = new ObjectMapper();
    private final DiscoveryHttp http = mock(DiscoveryHttp.class);
    private final DiscoveryVideos videos = new DiscoveryVideos(http, new DiscoveryLimits(), true);
    private static final String REV = "\"file-v1\"";

    private static DiscoveryProviders.Entry hit(String source, DiscoverySource origin, String license) {
        return new DiscoveryProviders.Entry(source, origin, "影像", "", "https://archive.org/details/River",
                "2019", license, "视频", null);
    }

    private ObjectNode archive() throws IOException {
        ObjectNode meta = json.createObjectNode().put("server", "dn600301.us.archive.org").put("dir", "/0/items/River");
        meta.putObject("metadata").put("mediatype", "movies").put("identifier", "River").put("title", "山溪")
                .put("creator", "作者").put("licenseurl", "https://creativecommons.org/licenses/by/4.0/");
        var files = meta.putArray("files");
        files.addObject().put("size", 5000).put("height", 720).put("name", "River HD.mp4");
        files.addObject().put("size", 2000).put("height", 240).put("name", "River_SD.mp4");
        when(http.videoMetadata(URI.create("https://archive.org/metadata/River"))).thenReturn(meta);
        return meta;
    }

    @Test void onlyEligiblePublicSearchHitsCanInitiatePlayback() {
        var movie = hit("archive:River", ARCHIVE, "CC BY 4.0");
        assertNull(new DiscoveryVideos(http, new DiscoveryLimits(), false).register(1, movie));
        for (var item : List.of(hit("tvmaze:45", TVMAZE, "CC BY-SA"), hit("desktop:show", DESKTOP, "CC0"),
                hit("archive:River", ARCHIVE, ""), hit("archive:River", ARCHIVE, "CC BY-NC 3.0"),
                hit("commons:10", NASA, "CC0"), hit("nasa:..", NASA, ""), hit("archive:folder/movie", ARCHIVE, "CC0"))) {
            assertNull(videos.register(1, item));
        }
        String key = videos.register(1, movie);
        assertNotNull(key);
        assertThrows(AuthException.class, () -> videos.preview(2, key, false));
        assertThrows(AuthException.class, () -> videos.preview(1, "archive:River", false));
        verifyNoInteractions(http);
    }

    @Test void archiveSelectionRequiresMatchingPublicCatalogRecordAndApprovedFiles() throws Exception {
        var data = archive();
        var hd = VideoOrigin.resolve(http, "archive:River", false);
        assertEquals("https://dn600301.us.archive.org/0/items/River/River%20HD.mp4", hd.file().toASCIIString());
        assertEquals("240p", VideoOrigin.resolve(http, "archive:River", true).quality());
        data.put("is_dark", true);
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "archive:River", true));
        data.remove("is_dark");
        var details = (ObjectNode) data.get("metadata");
        details.put("access-restricted-item", "true");
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "archive:River", true));
        details.remove("access-restricted-item");
        details.put("licenseurl", "https://creativecommons.org/licenses/by-nc-nd/4.0/");
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "archive:River", true));
        details.put("licenseurl", "https://creativecommons.org/publicdomain/zero/1.0/");
        data.put("server", "example.org");
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "archive:River", true));
        data.put("server", "ia800100.us.archive.org");
        ((ObjectNode)data.path("files").get(0)).put("private", true);
        ((ObjectNode)data.path("files").get(1)).put("name", "nested/missing.mp4");
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "archive:River", false));
    }

    @Test void commonVideoUsesOnlyOriginalWebmAndRetainsAttributionAsPlainText() throws Exception {
        var data = json.createObjectNode();
        var info = data.putObject("query").putArray("pages").addObject().put("ns", 6)
                .put("pageid", 70).put("title", "File:海岸.webm").putArray("imageinfo").addObject()
                .put("url", "https://upload.wikimedia.org/wikipedia/commons/b/b3/Sea.webm?utm_source=commons")
                .put("size", 4096).put("mime", "video/webm");
        var fields = info.putObject("extmetadata");
        fields.putObject("Artist").put("value", "<a>Creator</a>");
        fields.putObject("LicenseShortName").put("value", "CC BY-SA 4.0");
        fields.putObject("LicenseUrl").put("value", "https://creativecommons.org/licenses/by-sa/4.0");
        when(http.query(eq(COMMONS), anyString(), isNull())).thenReturn(data);
        var origin = VideoOrigin.resolve(http, "commons:70", false);
        assertEquals("Creator", origin.credit());
        assertNull(origin.file().getQuery());
        assertEquals("海岸", origin.title());
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "commons:71", false));
        info.put("url", "https://example.com/wikipedia/commons/b/b3/Sea.webm");
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "commons:70", false));
    }

    @Test void nasaManifestsOnlyContributeAFixedRenditionAndCannotOverrideTheDestination() throws Exception {
        var data = json.createObjectNode();
        var video = data.putObject("collection").putArray("items").addObject().putArray("data").addObject()
                .put("title", "太阳").put("nasa_id", "Sun").put("media_type", "video").put("center", "GSFC");
        when(http.query(eq(NASA), anyString(), isNull())).thenReturn(data);
        var assets = json.createObjectNode();
        var list = assets.putObject("collection").putArray("items");
        list.addObject().put("href", "http://example.com/video/Sun/Sun~medium.mp4");
        when(http.videoMetadata(URI.create("https://images-api.nasa.gov/asset/Sun"))).thenReturn(assets);
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "nasa:Sun", false));
        list.addObject().put("href", "http://images-assets.nasa.gov/video/Sun/Sun~small.mp4");
        var origin = VideoOrigin.resolve(http, "nasa:Sun", false);
        assertEquals("https://images-assets.nasa.gov/video/Sun/Sun~small.mp4", origin.file().toString());
        video.put("description", "Courtesy of a third party");
        assertThrows(AuthException.class, () -> VideoOrigin.resolve(http, "nasa:Sun", false));
    }

    private static VideoBody body(VideoOrigin origin, int status, String range, String tag, String mime, long count) {
        var headers = HttpHeaders.of(Map.of("Content-Range", List.of(range), "Content-Type", List.of(mime),
                "ETag", List.of(tag), "Content-Length", List.of(Long.toString(count))), (a,b) -> true);
        var reply = mock(HttpResponse.ResponseInfo.class);
        when(reply.statusCode()).thenReturn(status);
        when(reply.headers()).thenReturn(headers);
        return new VideoBody(reply, origin, 0, 127, 5000, REV);
    }

    private static Flow.Subscription deliver(VideoBody body, byte[] data) {
        var subscription = mock(Flow.Subscription.class);
        var sent = new AtomicBoolean();
        doAnswer(call -> {
            if (!sent.getAndSet(true)) {
                body.onNext(List.of(ByteBuffer.wrap(data)));
                body.onComplete();
            }
            return null;
        }).when(subscription).request(1);
        body.onSubscribe(subscription);
        return subscription;
    }

    @Test void streamEnforcesExactRangeMimeLengthAndRevisionBeforeReading() throws Exception {
        archive();
        var origin = VideoOrigin.resolve(http, "archive:River", false);
        String range = "bytes 0-127/5000";
        for (var rejected : List.of(body(origin, 302, range, REV, "video/mp4", 128),
                body(origin, 200, range, REV, "video/mp4", 128),
                body(origin, 206, "bytes 1-128/5000", REV, "video/mp4", 128),
                body(origin, 206, range, REV, "text/html", 128),
                body(origin, 206, range, REV, "video/mp4", 127),
                body(origin, 206, range, "\"file-v2\"", "video/mp4", 128))) {
            var incoming = deliver(rejected, new byte[128]);
            assertTrue(rejected.getBody().toCompletableFuture().isCompletedExceptionally());
            verify(incoming).cancel();
            verify(incoming, never()).request(anyLong());
        }
        for (int size : List.of(124, 129)) {
            try (var shortBody = body(origin, 206, range, REV, "video/mp4", 128)) {
                deliver(shortBody, new byte[size]);
                assertThrows(IOException.class, () -> shortBody.transfer(new ByteArrayOutputStream()));
            }
        }
    }

    @Test void checkedPreviewExposesOnlyThePageAndASameOriginUrlAndCanResumeAfterRestart() throws Exception {
        archive();
        var origin = VideoOrigin.resolve(http, "archive:River", false);
        when(http.video(any(), eq(0L), eq(127L), anyLong(), nullable(String.class))).thenAnswer(call -> {
            var body = body(origin, 206, "bytes 0-127/5000", REV, "video/mp4", 128);
            deliver(body, ByteBuffer.allocate(128).putInt(24).putInt(0x66747970).array());
            return body;
        });
        var key = videos.register(1, hit("archive:River", ARCHIVE, "CC BY 4.0"));
        var preview = videos.preview(1, key, false);
        assertEquals(5000, preview.video().bytes());
        assertTrue(preview.streamUrl().startsWith("/api/media/discover/videos/" + key + "/stream?"));
        assertFalse(json.writeValueAsString(preview).contains("dn600301"));
        assertThrows(AuthException.class, () -> videos.selected(2, key, false, preview.video().revision()));
        assertThrows(AuthException.class, () -> videos.selected(1, key, true, preview.video().revision()));
        var output = new ByteArrayOutputStream();
        videos.stream(1, key, preview.video(), 0, 127, () -> output);
        clearInvocations(http);
        var cached = videos.chunk(1, "archive:River", false, preview.video().revision(), 0, 128);
        assertEquals(128, cached.reusedBytes());
        assertArrayEquals(output.toByteArray(), cached.data());
        videos.stream(1, key, preview.video(), 1, 23, ByteArrayOutputStream::new);
        verifyNoInteractions(http);
        var cold = new DiscoveryVideos(http, new DiscoveryLimits(), true);
        assertThrows(AuthException.class, () -> cold.chunk(1, "archive:River", false, "stale", 0, 128));
        assertEquals(128, cold.chunk(1, "archive:River", false, preview.video().revision(), 0, 128).data().length);
    }
}
