package com.web.backen.media;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthExceptionHandler;
import com.web.backen.auth.AuthService;
import com.web.backen.discovery.DiscoveryVideos;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static com.web.backen.media.MediaVideoCopies.BLOCK;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MediaVideoCopiesTest {
    private static final String API = "/api/media/discover/videos";
    private static final String REV = "a".repeat(64);
    @TempDir Path folder;
    private MediaFixture f;
    private DiscoveryVideos remote;
    private MediaVideoCopies copies;

    @BeforeEach void start() {
        f = new MediaFixture(MediaFixture.memory(), folder, BLOCK * 4L);
        remote = mock(DiscoveryVideos.class);
        copies = service(f, remote);
    }

    @AfterEach void close() { f.db.execute("SHUTDOWN"); }

    private static DiscoveryVideos.Info video(long size, String revision) {
        return new DiscoveryVideos.Info("archive:orbit", "星环漫游", "Internet Archive",
                "https://archive.org/details/orbit", "测试作者", "CC BY 4.0", "720p", false,
                size, 24, "video/mp4", revision);
    }

    private static MediaVideoCopies service(MediaFixture f, DiscoveryVideos remote) {
        return new MediaVideoCopies(f.catalog, f.db, f.files, f.retirement, remote);
    }

    @Test void privateReceiptAndPublicationAreAtomic() throws Exception { checkCopy(f, folder); }

    static void checkCopy(MediaFixture f, Path folder) throws Exception {
        byte[] media = Files.readAllBytes(Path.of("../front/public/cinema/orbit.mp4"));
        var info = video(media.length, REV);
        DiscoveryVideos remote = mock(DiscoveryVideos.class);
        when(remote.chunk(eq(f.owner.id()), eq(info.sourceId()), eq(false), eq(REV), anyLong(), anyInt()))
                .thenAnswer(call -> {
                    assertFalse(TransactionSynchronizationManager.isActualTransactionActive());
                    int start = Math.toIntExact((long) call.getArgument(4));
                    return new DiscoveryVideos.Chunk(info, Arrays.copyOfRange(media, start, start + (int) call.getArgument(5)), 0);
                });
        MediaVideoCopies copies = service(f, remote);
        var workers = Executors.newFixedThreadPool(2);
        String key;
        try {
            var left = workers.submit(() -> copies.begin(f.owner, info));
            var right = workers.submit(() -> copies.begin(f.owner, info));
            key = left.get(10, TimeUnit.SECONDS).id();
            assertEquals(key, right.get(10, TimeUnit.SECONDS).id());
        } finally { workers.shutdownNow(); }
        assertEquals(1, f.catalog.copies(f.owner.id(), null).size());
        assertTrue(f.catalog.library(f.other).copies().isEmpty());
        assertThrows(AuthException.class, () -> copies.next(f.other, key, 0, () -> {}));
        assertThrows(AuthException.class, () -> copies.cancel(f.root, key));
        assertThrows(AuthException.class, () -> copies.begin(f.owner, video(media.length, "b".repeat(64))));
        var first = copies.next(f.owner, key, 0, () -> {}).copy();
        assertEquals(BLOCK, first.offset());
        assertEquals(first, copies.next(f.owner, key, 0, () -> {}).copy()); // lost response
        verify(remote, times(1)).chunk(anyLong(), anyString(), anyBoolean(), anyString(), anyLong(), anyInt());
        assertNull(first.seriesId());
        var partial = f.catalog.library(f.owner);
        assertTrue(partial.series().isEmpty());
        assertEquals(0, partial.quota().usedBytes());
        assertEquals(media.length, partial.quota().reservedBytes());
        assertFalse(f.json.writeValueAsString(partial).contains(REV));

        // A restart between fsync and commit can leave bytes after the last acknowledged offset.
        Files.write(folder.resolve(key + ".blob"), new byte[]{5, 9, 1}, java.nio.file.StandardOpenOption.APPEND);
        new MediaSchema(f.db).migrate();
        var recovered = service(f, remote);
        var row = first;
        while (row.offset() < row.bytes()) row = recovered.next(f.owner, key, row.offset(), () -> {}).copy();
        assertNotNull(row.seriesId());
        assertEquals(row, copies.next(f.owner, key, first.offset(), () -> {}).copy());
        assertEquals(row, copies.begin(f.owner, info));
        assertEquals(0, f.catalog.quota(f.owner.id()).reservedBytes());
        assertEquals(media.length, f.catalog.quota(f.owner.id()).usedBytes());
        var saved = f.catalog.single(f.owner.id(), row.seriesId());
        assertFalse(saved.shared());
        assertTrue(saved.mine());
        assertEquals("CC BY 4.0 · 测试作者", saved.source().license());
        assertEquals("本机缓存", saved.tags().get(0));
        assertEquals(1, saved.episodes().size());
        assertEquals("video/mp4", saved.episodes().get(0).mime());
        assertEquals(key, saved.episodes().get(0).id());
        assertArrayEquals(media, Files.readAllBytes(folder.resolve(key + ".blob")));
        assertThrows(AuthException.class, () -> copies.cancel(f.owner, key));
        assertThrows(AuthException.class, () -> f.catalog.single(f.root.id(), saved.id()));
        assertTrue(f.library.delete(f.owner, saved.id()));
        assertTrue(f.catalog.copies(f.owner.id(), null).isEmpty());
        assertFalse(Files.exists(folder.resolve(key + ".blob")));
        f.retirement.sweep();
    }

    @Test void reservationsShareQuotaWithUploadsAndExpiredPartialFilesAreReclaimed() {
        var info = video(BLOCK * 3L, REV);
        var row = copies.begin(f.owner, info);
        String series = f.series(f.owner, false);
        assertEquals(413, assertThrows(AuthException.class, () -> f.begin(f.owner, series, BLOCK + 1)).getStatus());
        when(remote.chunk(anyLong(), anyString(), anyBoolean(), anyString(), anyLong(), anyInt()))
                .thenReturn(new DiscoveryVideos.Chunk(info, new byte[BLOCK], 0));
        copies.next(f.owner, row.id(), 0, () -> {});
        Path file = folder.resolve(row.id() + ".blob");
        assertTrue(Files.isRegularFile(file));
        f.db.update("UPDATE media_video_copies SET updated_ms=0 WHERE id=?", row.id());
        assertTrue(f.catalog.library(f.owner).copies().isEmpty());
        assertEquals(0, f.catalog.quota(f.owner.id()).reservedBytes());
        f.retirement.sweep();
        assertFalse(Files.exists(file));
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_video_copies"));
        f.begin(f.owner, series, BLOCK * 2L);
        assertEquals(413, assertThrows(AuthException.class, () -> copies.begin(f.owner, info)).getStatus());
    }

    @Test void cancellationWinsWhileAChunkIsArriving() throws Exception {
        var info = video(300, REV);
        var row = copies.begin(f.owner, info);
        var inFlight = new CountDownLatch(1);
        var proceed = new CountDownLatch(1);
        when(remote.chunk(anyLong(), anyString(), anyBoolean(), anyString(), anyLong(), anyInt()))
                .thenAnswer(call -> {
                    inFlight.countDown();
                    assertTrue(proceed.await(6, TimeUnit.SECONDS));
                    return new DiscoveryVideos.Chunk(info, new byte[300], 0);
                });
        var pool = Executors.newSingleThreadExecutor();
        try {
            var next = pool.submit(() -> assertThrows(AuthException.class, () -> copies.next(f.owner, row.id(), 0, () -> {})));
            assertTrue(inFlight.await(6, TimeUnit.SECONDS));
            assertTrue(copies.cancel(f.owner, row.id()));
            proceed.countDown();
            assertEquals(404, next.get(6, TimeUnit.SECONDS).getStatus());
            assertTrue(f.catalog.copies(f.owner.id(), null).isEmpty());
            assertFalse(Files.exists(folder.resolve(row.id() + ".blob")));
        } finally { proceed.countDown(); pool.shutdownNow(); }
    }

    @Test void versionMismatchTruncatedBlockOrCorruptContainerCannotPublish() {
        var info = video(300, REV);
        String key = copies.begin(f.owner, info).id();
        when(remote.chunk(anyLong(), anyString(), anyBoolean(), anyString(), anyLong(), anyInt()))
                .thenReturn(new DiscoveryVideos.Chunk(video(300, "b".repeat(64)), new byte[300], 0))
                .thenReturn(new DiscoveryVideos.Chunk(info, new byte[299], 0))
                .thenReturn(new DiscoveryVideos.Chunk(info, new byte[300], 0));
        Path file = folder.resolve(key + ".blob");
        for (int i = 0; i < 3; i++) {
            assertThrows(AuthException.class, () -> copies.next(f.owner, key, 0, () -> {}));
            assertEquals(0, f.catalog.copies(f.owner.id(), key).get(0).offset());
            assertTrue(f.catalog.library(f.owner).series().isEmpty());
            if (i < 2) assertFalse(Files.exists(file));
        }
        assertTrue(copies.cancel(f.owner, key));
        assertFalse(Files.exists(file));
    }

    @Test void revokedSessionCannotCommitAChunkThatWasStillDownloading() throws Exception {
        var auth = f.auth.createSessionForUser(f.owner.id());
        var cookie = new Cookie(AuthService.COOKIE_NAME, auth.token());
        var api = MockMvcBuilders.standaloneSetup(new MediaVideoController(f.auth, remote, copies))
                .setControllerAdvice(new AuthExceptionHandler()).build();
        when(remote.enabled()).thenReturn(true);
        var info = video(BLOCK * 2L, REV);
        String key = copies.begin(f.owner, info).id();
        when(remote.chunk(anyLong(), anyString(), anyBoolean(), anyString(), anyLong(), anyInt()))
                .thenAnswer(call -> {
                    f.db.update("DELETE FROM user_sessions WHERE user_id=?", f.owner.id());
                    return new DiscoveryVideos.Chunk(info, new byte[BLOCK], 0);
                });
        api.perform(post(API + "/cache/" + key + "/next").cookie(cookie)
                .header("X-CSRF-Token", auth.csrfToken()).param("offset","0")).andExpect(status().isUnauthorized());
        assertEquals(0, f.catalog.copies(f.owner.id(), key).get(0).offset());
        assertFalse(Files.exists(folder.resolve(key + ".blob")));
    }

    @Test void mediaControllerRequiresLoginCsrfAndOwnerAndHonoursHeadAndSuffixRange() throws Exception {
        var auth = f.auth.createSessionForUser(f.owner.id());
        var cookie = new Cookie(AuthService.COOKIE_NAME, auth.token());
        var api = MockMvcBuilders.standaloneSetup(new MediaVideoController(f.auth, remote, copies))
                .setControllerAdvice(new AuthExceptionHandler()).build();
        String path = API + "/hit";
        api.perform(get(path)).andExpect(status().isUnauthorized());
        api.perform(get(path).cookie(cookie)).andExpect(status().isNotFound());
        when(remote.enabled()).thenReturn(true);
        var info = video(300, REV);
        when(remote.selected(f.owner.id(), "hit", false, REV)).thenReturn(info);
        when(remote.forStream(f.owner.id(), "hit", false, REV)).thenReturn(info);
        api.perform(get(path).cookie(cookie).header("X-Media-Owner", f.other.id())).andExpect(status().isForbidden());
        api.perform(post(path + "/cache").cookie(cookie).param("v", REV)).andExpect(status().isForbidden());
        api.perform(post(path + "/cache").cookie(cookie).header("X-CSRF-Token", auth.csrfToken()).param("v", REV))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.offset").value(0));
        var row = f.catalog.library(f.owner).copies().get(0);
        api.perform(post(API + "/cache/" + row.id() + "/next").cookie(cookie).param("offset","0"))
                .andExpect(status().isForbidden());
        api.perform(delete(API + "/cache/" + row.id()).cookie(cookie)).andExpect(status().isForbidden());
        api.perform(head(path + "/stream").cookie(cookie).param("v", REV).header("Range", "bytes=0-6"))
                .andExpect(status().isOk()).andExpect(header().string("Content-Length", "300"))
                .andExpect(content().bytes(new byte[0]));
        api.perform(get(path + "/stream").cookie(cookie).param("v", REV).header("Range", "bytes=399-"))
                .andExpect(status().isRequestedRangeNotSatisfiable()).andExpect(header().string("Content-Range","bytes */300"));
        doAnswer(call -> {
            ((DiscoveryVideos.Sink) call.getArgument(5)).open().write(new byte[]{3, 2, 1});
            return null;
        }).when(remote).stream(eq(f.owner.id()), eq("hit"), eq(info), eq(297L), eq(299L), any());
        api.perform(get(path + "/stream").cookie(cookie).param("v", REV).header("Range", "bytes=-3"))
                .andExpect(status().isPartialContent()).andExpect(content().bytes(new byte[]{3, 2, 1}))
                .andExpect(header().string("Content-Range", "bytes 297-299/300"))
                .andExpect(header().string("Cache-Control", "private, no-store"));
    }
}
