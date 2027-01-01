package com.web.backen.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;

import static com.web.backen.media.MediaFixture.wav;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MediaControllerTest {
    private static final String BASE = "/api/media";
    @TempDir Path directory;
    private MediaFixture f;
    private MockMvc api;
    private AuthService.AuthSession alice, bob, root, trial;

    @BeforeEach
    void start() {
        f = new MediaFixture(MediaFixture.memory(), directory, 12L * MediaFiles.CHUNK);
        api = f.http();
        alice = f.auth.createSessionForUser(f.owner.id());
        bob = f.auth.createSessionForUser(f.other.id());
        root = f.auth.createSessionForUser(f.root.id());
        trial = f.auth.createSessionForUser(f.trial.id());
    }

    @AfterEach void stop() { f.db.execute("SHUTDOWN"); }

    private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder action, AuthService.AuthSession user) {
        return action.cookie(new Cookie(AuthService.COOKIE_NAME, user.token())).header("X-CSRF-Token", user.csrfToken());
    }

    private JsonNode ok(MockHttpServletRequestBuilder action, AuthService.AuthSession user) throws Exception {
        byte[] payload = api.perform(as(action, user)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.code").value(200)).andReturn().getResponse().getContentAsByteArray();
        return f.json.readTree(payload).get("data");
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder action, Object... pairs) {
        return action.contentType(MediaType.APPLICATION_JSON).content(f.data(pairs).toString());
    }

    private MockHttpServletRequestBuilder piece(String upload, int offset, byte[] payload) {
        return put(BASE + "/uploads/" + upload).param("offset", String.valueOf(offset))
                .contentType(MediaType.APPLICATION_OCTET_STREAM).content(payload);
    }

    @Test
    void guestsTrialsAndWrongCsrfNeverReachBinaryOrMetadataResources() throws Exception {
        String series = f.series(f.owner, false);
        String id = f.begin(f.owner, series, 80);
        api.perform(get(BASE + "/library")).andExpect(status().isUnauthorized());
        api.perform(as(get(BASE + "/library"), trial)).andExpect(status().isForbidden());
        api.perform(as(post(BASE + "/series"), trial)).andExpect(status().isForbidden());
        api.perform(as(head(BASE + "/series/" + series + "/cover"), trial)).andExpect(status().isForbidden());
        api.perform(json(post(BASE + "/series"), "title", "缺少校验")
                .cookie(new Cookie(AuthService.COOKIE_NAME, alice.token()))).andExpect(status().isForbidden());
        api.perform(piece(id, 0, wav(18)).cookie(new Cookie(AuthService.COOKIE_NAME, alice.token()))
                .header("X-CSRF-Token", bob.csrfToken())).andExpect(status().isForbidden());
        api.perform(delete(BASE + "/series/" + series).cookie(new Cookie(AuthService.COOKIE_NAME, alice.token())))
                .andExpect(status().isForbidden());
        api.perform(as(json(post(BASE + "/series"), "title", "不能共享", "shared", true), alice))
                .andExpect(status().isForbidden());
        assertEquals(0, f.catalog.upload(f.owner.id(), id).offset());
        assertFalse(Files.exists(directory.resolve(id + ".blob")));
    }

    @Test
    void tabPinnedToAnotherAccountCannotReadModifyOrTransferUnderANewSession() throws Exception {
        String key = f.series(f.owner, false);
        String id = f.begin(f.owner, key, 200);
        String path = BASE + "/series/" + key;
        String stale = Long.toString(bob.user().id());
        // The cookie AND CSRF here are valid for Alice. The open tab belongs to Bob.
        for (var action : List.of(get(BASE + "/library"), get(BASE + "/uploads/" + id),
                delete(path), json(put(path), "title", "覆盖"), piece(id, 0, wav(10)),
                json(post(BASE + "/bookmarks"), "url", "https://example.org", "title", "保存"))) {
            api.perform(as(action.header("X-Media-Owner", stale), alice)).andExpect(status().isForbidden());
        }
        var live = ok(get(BASE + "/library").header("X-Media-Owner", Long.toString(alice.user().id())), alice);
        assertEquals(0, live.path("bookmarks").size());
        assertEquals(0, live.path("uploads").get(0).path("offset").asLong());
        assertEquals("海风与鸟鸣", live.path("series").get(0).path("title").asText());
    }

    @Test
    void sessionRevocationWhileWaitingForAChunkPreventsDeliveryToStorage() {
        String key = f.series(f.owner, false);
        String id = f.begin(f.owner, key, 180);
        var req = new MockHttpServletRequest("PUT", BASE + "/uploads/" + id);
        req.setCookies(new Cookie(AuthService.COOKIE_NAME, alice.token()));
        req.addHeader("X-CSRF-Token", alice.csrfToken());
        req.setContentType(MediaType.APPLICATION_OCTET_STREAM_VALUE);
        var controller = new MediaController(f.auth, f.catalog, f.library, f.uploads, new MediaStreaming(f.files), f.json);
        controller.authorize(req, new MockHttpServletResponse());
        f.auth.logout(req);
        req.setContent(wav(8));
        assertEquals(401, assertThrows(AuthException.class, () -> controller.append(f.owner, id, 0, req)).getStatus());
        assertEquals(0, f.catalog.upload(f.owner.id(), id).offset());
        assertFalse(Files.exists(directory.resolve(id + ".blob")));
    }

    @Test
    void resumedUploadPublishesOnceAndOnlyAfterAllBytesPassValidation() throws Exception {
        String key = ok(json(post(BASE + "/series"), "title", " 海的方向 ", "tags", List.of("海", "海")), alice)
                .get("id").asText();
        String path = BASE + "/series/" + key;
        byte[] bytes = wav(700000);
        JsonNode job = ok(json(post(path + "/uploads"), "filename", "潮汐.wav", "bytes", bytes.length,
                "duration", 87.5), alice);
        String id = job.get("id").asText();
        String check = BASE + "/uploads/" + id;
        String stream = path + "/episodes/" + id + "/stream";
        assertFalse(job.has("requestId"));
        assertFalse(ok(get(check), alice).has("proof"));
        api.perform(as(get(check), bob)).andExpect(status().isNotFound());
        api.perform(as(delete(check), root)).andExpect(status().isNotFound());
        api.perform(as(piece(id, 0, new byte[]{1}), bob)).andExpect(status().isNotFound());
        api.perform(as(piece(id, 0, bytes), alice)).andExpect(status().isPayloadTooLarge());
        int cut = MediaFiles.CHUNK;
        assertEquals(cut, ok(piece(id, 0, Arrays.copyOf(bytes, cut)), alice).get("offset").asInt());
        api.perform(as(get(stream), alice)).andExpect(status().isNotFound());
        api.perform(as(post(check + "/complete"), alice)).andExpect(status().isConflict());
        api.perform(as(piece(id, 0, new byte[]{1}), alice)).andExpect(status().isConflict());
        JsonNode status = ok(get(check), alice);
        assertEquals(cut, status.get("offset").asInt());
        checkProof(status.path("proof"), cut, bytes);
        api.perform(as(get(check), root)).andExpect(status().isNotFound());
        assertEquals(bytes.length, ok(get(BASE + "/library"), alice).path("quota").get("reservedBytes").asInt());
        ok(piece(id, cut, Arrays.copyOfRange(bytes, cut, bytes.length)), alice);
        JsonNode full = ok(post(check + "/complete"), alice);
        assertEquals(1, ok(post(check + "/complete"), alice).path("episodes").size());
        assertEquals(stream, full.path("episodes").get(0).get("streamUrl").asText());
        assertEquals("潮汐", full.path("episodes").get(0).get("title").asText());
        assertEquals("audio/wav", full.path("episodes").get(0).get("mime").asText());
        assertEquals(1, full.get("tags").size());
        JsonNode quota = ok(get(BASE + "/library"), alice).path("quota");
        assertEquals(bytes.length, quota.get("usedBytes").asInt());
        assertEquals(0, quota.get("reservedBytes").asInt());
        api.perform(as(get(stream), alice)).andExpect(status().isOk()).andExpect(content().bytes(bytes));
        api.perform(as(get(stream), root)).andExpect(status().isNotFound());
        api.perform(as(get(stream), bob)).andExpect(status().isNotFound());
        api.perform(as(delete(path), root)).andExpect(status().isNotFound());
        api.perform(as(get(BASE + "/library").param("userId", "1"), root))
                .andExpect(content().string(not(containsString(key))));
        assertTrue(ok(delete(path), alice).booleanValue());
        assertFalse(Files.exists(directory.resolve(id + ".blob")));
        api.perform(as(get(stream), alice)).andExpect(status().isNotFound());
    }

    private static void checkProof(JsonNode proof, int committed, byte[] bytes) throws Exception {
        int block = 4 * 1024 * 1024;
        assertEquals(committed, proof.get("offset").asInt());
        assertEquals(block, proof.get("blockBytes").asInt());
        assertEquals((committed + block - 1) / block, proof.get("hashes").size());
        for (int offset = 0; offset < committed; offset += block) {
            byte[] sample = Arrays.copyOfRange(bytes, offset, Math.min(committed, offset + block));
            String expected = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(sample));
            assertEquals(expected, proof.get("hashes").get(offset / block).asText());
        }
    }

    @Test
    void resumeCoversTheMiddleAndTailAcrossUnevenTransferBoundaries() throws Exception {
        String series = f.series(f.owner, false);
        byte[] bytes = wav(4_500_007);
        String id = f.begin(f.owner, series, bytes.length);
        int offset = 0;
        int committed = bytes.length - 15;
        while (offset < committed) {
            int end = Math.min(committed, offset + 999_993);
            f.uploads.append(f.owner, id, offset, Arrays.copyOfRange(bytes, offset, end));
            offset = end;
        }
        String path = BASE + "/uploads/" + id;
        var proof = ok(get(path), alice).get("proof");
        checkProof(proof, committed, bytes);
        bytes[5_010_147] = 1;
        byte[] different = Arrays.copyOfRange(bytes, MediaFiles.PROOF_BLOCK, 2 * MediaFiles.PROOF_BLOCK);
        assertNotEquals(proof.path("hashes").get(1).asText(),
                HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(different)));
        api.perform(as(get(path), bob)).andExpect(status().isNotFound());
    }

    @Test
    void retryKeyIsScopedToOneOwnerAndOneActiveReservation() throws Exception {
        String first = BASE + "/series/" + f.series(f.owner, false) + "/uploads";
        String other = BASE + "/series/" + f.series(f.other, false) + "/uploads";
        String key = MediaInput.newId();
        byte[] bytes = wav(40000);
        Object[] request = {"requestId", key, "filename", " 潮.wav", "bytes", bytes.length};
        var job = ok(json(post(first), request), alice);
        String id = job.path("id").asText();
        assertNotEquals(key, id);
        assertEquals(key, job.path("requestId").asText());
        assertEquals(" 潮.wav", job.path("filename").asText());
        ok(piece(id, 0, Arrays.copyOf(bytes, 70)), alice);
        var retry = ok(json(post(first), request), alice);
        assertEquals(id, retry.path("id").asText());
        assertEquals(70, retry.path("offset").asLong());
        checkProof(ok(get(BASE + "/uploads/" + id), alice).path("proof"), 70, bytes);
        ok(piece(id, 70, Arrays.copyOfRange(bytes, 70, 70000)), alice);
        checkProof(ok(get(BASE + "/uploads/" + id), alice).path("proof"), 70000, bytes);
        var state = ok(get(BASE + "/library"), alice);
        assertEquals(1, state.path("uploads").size());
        assertEquals(key, state.path("uploads").path(0).path("requestId").asText());
        assertFalse(state.path("uploads").path(0).has("proof"));
        assertEquals(bytes.length, state.path("quota").path("reservedBytes").asLong());
        api.perform(as(json(post(first), request), bob)).andExpect(status().isNotFound());
        api.perform(as(json(post(first), "requestId", key, "filename", "换.wav", "bytes", bytes.length), alice))
                .andExpect(status().isConflict());
        api.perform(as(json(post(first), "requestId", "bad", "filename", "潮.wav", "bytes", bytes.length), alice))
                .andExpect(status().isBadRequest());
        assertNotEquals(id, ok(json(post(other), request), bob).path("id").asText());
        ok(delete(BASE + "/uploads/" + id), alice);
        assertNotEquals(id, ok(json(post(first), request), alice).path("id").asText());
    }

    @Test
    void headAndSeekServeCorrectContentAndNeverLeakPrivateBytes() throws Exception {
        String key = f.series(f.root, true);
        byte[] bytes = wav(1200);
        String episode = f.addEpisode(f.root, key, bytes);
        String source = BASE + "/series/" + key + "/episodes/" + episode + "/stream";
        api.perform(as(head(source).header("Range", "bytes=1-2"), bob))
                .andExpect(status().isOk()).andExpect(header().longValue("Content-Length", bytes.length))
                .andExpect(header().string("Content-Type", "audio/wav"))
                .andExpect(header().string("Accept-Ranges", "bytes"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(content().bytes(new byte[0]));
        String etag = api.perform(as(get(source).header("Range", "bytes=4-20"), bob))
                .andExpect(status().isPartialContent()).andExpect(header().string("Content-Range", "bytes 4-20/2444"))
                .andExpect(header().longValue("Content-Length", 17))
                .andExpect(content().bytes(Arrays.copyOfRange(bytes, 4, 21)))
                .andReturn().getResponse().getHeader("ETag");
        assertNotNull(etag);
        for (String range : List.of("bytes=-4", "bytes=2440-", "bytes=2440-9999")) {
            api.perform(as(get(source).header("Range", range).header("If-Range", etag), alice))
                    .andExpect(status().isPartialContent()).andExpect(header().string("Content-Range", "bytes 2440-2443/2444"))
                    .andExpect(content().bytes(Arrays.copyOfRange(bytes, 2440, 2444)));
        }
        for (String range : List.of("bytes=-0", "bytes=2444-", "bytes=10-5", "bytes=abc", "bytes=0-1,4-5", "bytes=-")) {
            api.perform(as(get(source).header("Range", range), alice)).andExpect(status().isRequestedRangeNotSatisfiable())
                    .andExpect(header().string("Content-Range", "bytes */2444")).andExpect(content().bytes(new byte[0]));
        }
        api.perform(as(get(source).header("Range", "unknown=1-4"), bob))
                .andExpect(status().isOk()).andExpect(content().bytes(bytes));
        api.perform(as(get(source).header("Range", "bytes=1-4").header("If-Range", "\"old\""), bob))
                .andExpect(status().isOk()).andExpect(content().bytes(bytes));
        ok(json(put(BASE + "/series/" + key), "shared", false), root);
        api.perform(as(get(source).header("Range", "bytes=0-100"), alice)).andExpect(status().isNotFound())
                .andExpect(header().doesNotExist("Content-Range"));
        f.db.update("DELETE FROM user_sessions WHERE user_id=?", root.user().id());
        api.perform(as(get(source), root)).andExpect(status().isUnauthorized());
    }

    @Test
    void cachedBytesRequireAnAuthorizedAndAvailableRepresentationOnEveryValidation() throws Exception {
        String key = f.series(f.root, true);
        byte[] bytes = wav(1200);
        String episode = f.addEpisode(f.root, key, bytes);
        String stream = BASE + "/series/" + key + "/episodes/" + episode + "/stream";
        String tag = api.perform(as(get(stream).header("Range", "bytes=0-9"), bob))
                .andExpect(status().isPartialContent())
                .andExpect(header().string("Cache-Control", "private, no-cache, must-revalidate, no-transform"))
                .andExpect(header().string("Vary", containsString("Cookie")))
                .andExpect(header().string("X-Accel-Buffering", "no"))
                .andReturn().getResponse().getHeader("ETag");
        assertNotNull(tag);
        for (String value : List.of(tag, "*", "\"stale\", W/" + tag)) {
            api.perform(as(get(stream).header("If-None-Match", value).header("Range", "bytes=99999-"), bob))
                    .andExpect(status().isNotModified())
                    .andExpect(header().string("Cache-Control", containsString("must-revalidate")))
                    .andExpect(header().string("ETag", tag))
                    .andExpect(header().doesNotExist("Content-Range"))
                    .andExpect(content().bytes(new byte[0]));
        }
        api.perform(as(head(stream).header("If-None-Match", tag, "\"stale\""), bob))
                .andExpect(status().isNotModified());
        api.perform(as(get(stream).header("If-None-Match", "\"other\"").header("Range", "bytes=10-19"), bob))
                .andExpect(status().isPartialContent()).andExpect(content().bytes(Arrays.copyOfRange(bytes, 10, 20)));
        api.perform(as(get(stream).header("Range", "bytes=100000-"), bob))
                .andExpect(status().isRequestedRangeNotSatisfiable())
                .andExpect(header().string("Cache-Control", "private, no-store"));
        api.perform(as(get(stream).header("If-None-Match", tag).header("X-Media-Owner", "1"), bob))
                .andExpect(status().isForbidden()).andExpect(header().doesNotExist("ETag"));
        api.perform(get(stream).header("If-None-Match", tag)).andExpect(status().isUnauthorized())
                .andExpect(header().string("Cache-Control", "private, no-store"));
        ok(json(put(BASE + "/series/" + key), "shared", false), root);
        api.perform(as(get(stream).header("If-None-Match", tag), bob)).andExpect(status().isNotFound())
                .andExpect(header().doesNotExist("ETag")).andExpect(header().string("Cache-Control", "private, no-store"));
        Files.delete(directory.resolve(episode + ".blob"));
        api.perform(as(get(stream).header("If-None-Match", tag), root)).andExpect(status().isNotFound())
                .andExpect(header().doesNotExist("ETag"));
    }

    @Test
    void posterReplacementSharingAndRemovalUseServerTypesAndPrivateStorage() throws Exception {
        String key = f.series(f.root, true);
        String path = BASE + "/series/" + key + "/cover";
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB), "png", out);
        byte[] bytes = out.toByteArray();
        api.perform(as(put(path).contentType("image/png").content("<svg/>"), root)).andExpect(status().isBadRequest());
        api.perform(as(put(path).contentType("image/jpeg").content(bytes), root)).andExpect(status().isBadRequest());
        api.perform(as(put(path).contentType("image/png").content(bytes), alice)).andExpect(status().isNotFound());
        String first = ok(put(path).contentType("image/png").content(bytes), root).path("coverUrl").asText();
        assertTrue(first.startsWith(path + "?v="));
        String ownerTag = api.perform(as(get(first), root)).andExpect(status().isOk())
                .andReturn().getResponse().getHeader("ETag");
        String sharedTag = api.perform(as(get(first).header("If-None-Match", ownerTag), bob))
                .andExpect(status().isOk()).andReturn().getResponse().getHeader("ETag");
        assertNotEquals(ownerTag, sharedTag);
        api.perform(as(get(first).header("If-None-Match", sharedTag), bob))
                .andExpect(status().isNotModified()).andExpect(header().string("ETag", sharedTag));
        api.perform(as(head(first).header("If-None-Match", ownerTag), root)).andExpect(status().isNotModified());
        assertNotEquals(first, ok(put(path).contentType("image/png").content(bytes), root).path("coverUrl").asText());
        api.perform(as(get(path).header("If-None-Match", sharedTag), bob))
                .andExpect(status().isOk()).andExpect(content().contentType("image/png"))
                .andExpect(header().string("ETag", not(sharedTag)))
                .andExpect(content().bytes(bytes));
        assertEquals(bytes.length, f.catalog.quota(f.root.id()).usedBytes());
        assertTrue(ok(delete(path), root).get("coverUrl").isNull());
        assertEquals(0, f.catalog.quota(f.root.id()).usedBytes());
        api.perform(as(get(path).header("If-None-Match", "*"), bob)).andExpect(status().isNotFound());
    }

    @Test
    void validatesMetadataAndTreatsExternalSourcesOnlyAsPerAccountBookmarks() throws Exception {
        for (String url : List.of("javascript:alert(1)", "https://owner@author.example.org/", "http://example.org/",
                "https://localhost/", "https://127.0.0.1/", "file:///tmp/foo", "https://host.local/file")) {
            api.perform(as(json(post(BASE + "/bookmarks"), "title", "无效", "url", url), alice))
                    .andExpect(status().isBadRequest());
        }
        String link = "https://example.org/对海?q=1#segment";
        var invalid = f.data("name", "来源", "url", "file:///private", "title", "影像");
        api.perform(as(json(post(BASE + "/series"), "title", "来源", "source", invalid), alice))
                .andExpect(status().isBadRequest());
        var attribution = f.data("name", "公开目录", "url", link, "title", "原始片名", "license", "许可");
        var linked = ok(json(post(BASE + "/series"), "title", "来源", "source", attribution), alice);
        assertEquals(attribution, linked.get("source"));
        api.perform(as(json(put(BASE + "/series/" + linked.get("id").asText()),
                "shared", true, "confirmSourceShare", true), alice)).andExpect(status().isForbidden());
        api.perform(as(json(post(BASE + "/bookmarks"), "title", "公开目录", "url", link,
                "license", "a".repeat(201)), alice)).andExpect(status().isBadRequest());
        String id = ok(json(post(BASE + "/bookmarks"), "title", "海", "url", link, "source", "来源"), alice).get("id").asText();
        assertEquals(id, ok(json(post(BASE + "/bookmarks"), "title", "海", "url", link), alice).get("id").asText());
        assertEquals(1, ok(get(BASE + "/library"), alice).get("bookmarks").size());
        assertEquals(0, ok(get(BASE + "/library"), root).get("bookmarks").size());
        api.perform(as(delete(BASE + "/bookmarks/" + id), bob)).andExpect(status().isNotFound());
        ok(delete(BASE + "/bookmarks/" + id), alice);
        api.perform(as(json(post(BASE + "/series"), "title", "  "), alice)).andExpect(status().isBadRequest());
        api.perform(as(json(post(BASE + "/series"), "title", "海", "tags", List.of("重复\n标签")), alice))
                .andExpect(status().isBadRequest());
        api.perform(as(post(BASE + "/series").contentType("application/json").content("{\"title\":\"a\",\"title\":\"b\"}"), alice))
                .andExpect(status().isBadRequest());
        api.perform(as(post(BASE + "/series").contentType("application/json").content("[".repeat(70000)), alice))
                .andExpect(status().isPayloadTooLarge());
    }
}
