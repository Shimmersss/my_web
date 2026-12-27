package com.web.backen.media;

import com.web.backen.auth.AuthException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static com.web.backen.media.MediaFixture.wav;
import static org.junit.jupiter.api.Assertions.*;

class MediaLibraryTest {
    @TempDir Path path;
    private MediaFixture f;

    @BeforeEach
    void start() {
        f = new MediaFixture(MediaFixture.memory(), path, 4096);
    }

    @AfterEach void stop() {
        f.db.execute("SHUTDOWN");
    }

    @Test
    void progressIsViewerSpecificAndMutationsRequireOwnership() {
        checkSharing(f);
    }

    @Test
    void citationAndLicenseSurviveEditsButPrivateUrlsAndNotesStayPrivate() {
        checkCitation(f);
    }

    static void checkCitation(MediaFixture f) {
        // Simulate a previous on-disk library before the separate license column was added.
        var note = f.library.bookmark(f.owner, f.data("title", "私有备注", "url", "https://example.org/entry",
                "description", "CC BY-SA 仅为个人备注"));
        f.db.execute("ALTER TABLE media_bookmarks DROP COLUMN source_license");
        new MediaSchema(f.db).migrate();
        new MediaSchema(f.db).migrate();
        assertEquals(note, f.catalog.bookmarks(f.owner.id()).get(0));
        f.library.removeBookmark(f.owner, note.id());
        var saved = f.library.bookmark(f.owner, f.data("title", "片名", "url", "https://example.org/entry",
                "license", "CC0"));
        assertEquals("CC0", f.catalog.bookmarks(f.owner.id()).get(0).license());
        f.library.removeBookmark(f.owner, saved.id());
        var source = f.data("name", "TVmaze", "title", "原始片名", "url", "https://www.tvmaze.com/shows/21/tide",
                "license", "CC BY-SA");
        assertThrows(AuthException.class, () -> f.library.create(f.root,
                f.data("title", "剧集", "source", source, "shared", true, "confirmSourceShare", true)));
        var series = f.library.create(f.root, f.data("title", "剧集", "source", source));
        assertFalse(series.shared());
        assertEquals("CC BY-SA", series.source().license());
        assertThrows(AuthException.class, () -> f.catalog.single(f.other.id(), series.id()));
        var edited = f.library.edit(f.root, series.id(), f.data("title", "我自己的片名", "source", null));
        assertEquals(series.source(), edited.source());
        assertThrows(AuthException.class, () -> f.library.edit(f.root, series.id(), f.data("shared", true)));
        f.library.edit(f.root, series.id(), f.data("shared", true, "confirmSourceShare", true));
        assertEquals(series.source(), f.catalog.single(f.other.id(), series.id()).source());
        f.library.edit(f.root, series.id(), f.data("shared", false));
        assertThrows(AuthException.class, () -> f.library.edit(f.root, series.id(), f.data("shared", true)));
        f.library.delete(f.root, series.id());
        for (String link : List.of("https://example.org/show?private=1", "https://pan.quark.cn/s/secret",
                "https://archive.org/details/title?pin=1", "https://www.tvmaze.com.other.invalid/shows/12/tide")) {
            var privateSource = f.data("name", "个人书签", "title", "原名", "url", link, "license", "待核对");
            var title = f.library.create(f.root, f.data("title", "个人片单", "source", privateSource));
            f.library.edit(f.root, title.id(), f.data("shared", true, "confirmSourceShare", true));
            assertEquals(link, f.catalog.single(f.root.id(), title.id()).source().url());
            assertEquals("", f.catalog.single(f.owner.id(), title.id()).source().url());
            assertEquals("手动添加", f.catalog.single(f.owner.id(), title.id()).source().name());
            f.library.delete(f.root, title.id());
        }
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_series_sources"));
    }

    @Test
    void slowTransfersAreLimitedByViewerAndGlobalCapacityAndReleaseTheirSlots() {
        MediaSlots slots = new MediaSlots(2, 3);
        assertTrue(slots.acquire(1));
        assertTrue(slots.acquire(1));
        assertFalse(slots.acquire(1));
        assertTrue(slots.acquire(2));
        assertFalse(slots.acquire(3));
        slots.release(1);
        assertTrue(slots.acquire(3));
        slots.release(1);
        slots.release(2);
        slots.release(3);
        assertTrue(slots.acquire(1));
    }

    @Test
    void aSuspendedOwnerCannotFinishPendingWorkButExpiredFilesAreStillRetired() {
        checkRoleChange(f, path);
    }

    static void checkRoleChange(MediaFixture f, Path path) {
        String shared = f.series(f.root, true);
        String mine = f.series(f.owner, false);
        String episode = f.addEpisode(f.owner, mine, wav(40));
        String pending = f.begin(f.owner, mine, 90);
        f.uploads.append(f.owner, pending, 0, new byte[]{1});
        try {
            f.db.update("UPDATE users SET role='USER' WHERE id=?", f.root.id());
            assertThrows(AuthException.class, () -> f.catalog.single(f.other.id(), shared));
            assertEquals(403, assertThrows(AuthException.class, () ->
                    f.library.edit(f.root, shared, f.data("title", "过时操作", "shared", true))).getStatus());
            f.db.update("UPDATE users SET enabled=FALSE WHERE id=?", f.owner.id());
            assertEquals(403, assertThrows(AuthException.class, () ->
                    f.uploads.append(f.owner, pending, 1, new byte[]{2})).getStatus());
            assertThrows(AuthException.class, () -> f.library.delete(f.owner, mine));
            f.db.update("UPDATE media_uploads SET updated_ms=0 WHERE id=?", pending);
            f.retirement.sweep();
            assertFalse(Files.exists(path.resolve(pending + ".blob")));
            assertTrue(Files.isRegularFile(path.resolve(episode + ".blob")));
            assertEquals(0, f.catalog.quota(f.owner.id()).reservedBytes());
        } finally {
            f.db.update("UPDATE users SET enabled=TRUE WHERE id=?", f.owner.id());
            f.db.update("UPDATE users SET role='ROOT' WHERE id=?", f.root.id());
            f.library.delete(f.root, shared);
            f.library.delete(f.owner, mine);
            f.retirement.sweep();
        }
    }

    @Test
    void newlyCreatedLocalObjectsUsePrivatePermissionsAndReserveSpaceBeforeWriting() throws Exception {
        Path nested = path.resolve("private");
        var full = new MediaFiles(nested.toString(), 2048, 1024, Long.MAX_VALUE);
        String id = MediaInput.newId();
        assertEquals(507, assertThrows(AuthException.class, () -> full.append(id, 0, wav(8))).getStatus());
        assertFalse(Files.exists(nested.resolve(id + ".blob")));
        var normal = new MediaFiles(nested.toString(), 2048, 1024, 0);
        normal.append(id, 0, wav(8));
        Path file = nested.resolve(id + ".blob");
        assertArrayEquals(wav(8), Files.readAllBytes(file));
        if (path.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            assertEquals("rwx------", PosixFilePermissions.toString(Files.getPosixFilePermissions(nested)));
            assertEquals("rw-------", PosixFilePermissions.toString(Files.getPosixFilePermissions(file)));
        }
    }

    static void checkSharing(MediaFixture f) {
        String shared = f.series(f.root, true);
        String mine = f.series(f.owner, false);
        String first = f.addEpisode(f.root, shared, wav(50));
        String second = f.addEpisode(f.root, shared, wav(50));
        String myEpisode = f.addEpisode(f.owner, mine, wav(50));
        assertEquals(2, f.catalog.library(f.owner).series().size());
        assertFalse(f.catalog.single(f.owner.id(), shared).mine());
        assertTrue(f.catalog.single(f.root.id(), shared).mine());
        assertThrows(AuthException.class, () -> f.catalog.single(f.root.id(), mine));
        assertThrows(AuthException.class, () -> f.library.delete(f.root, mine));
        assertThrows(AuthException.class, () -> f.catalog.episode(f.owner.id(), mine, first));
        assertThrows(AuthException.class, () -> f.library.editEpisode(f.owner, shared, first, f.data("title", "越权")));
        assertThrows(AuthException.class, () -> f.library.deleteEpisode(f.owner, mine, first));
        assertThrows(AuthException.class, () -> f.library.reorder(f.root, shared, f.data("episodeIds", List.of(first, first))));
        assertThrows(AuthException.class, () -> f.library.reorder(f.root, shared, f.data("episodeIds", List.of(first, myEpisode))));
        assertThrows(AuthException.class, () -> f.library.reorder(f.root, shared, f.data("episodeIds", List.of(first))));
        var moved = f.library.reorder(f.root, shared, f.data("episodeIds", List.of(second, first)));
        assertEquals(second, moved.episodes().get(0).id());
        assertEquals(1, moved.episodes().get(0).order());
        var renamed = f.library.editEpisode(f.root, shared, first, f.data("title", "另一个标题", "description", "第一集"));
        assertEquals("第一集", renamed.episodes().get(1).description());
        assertEquals("另一个标题", renamed.episodes().get(1).title());
        f.library.progress(f.owner, shared, first, f.data("position", 0.25, "duration", 2.0));
        f.library.progress(f.other, shared, first, f.data("position", 5.0, "duration", 2.0, "finished", true));
        var ownerProgress = f.catalog.single(f.owner.id(), shared).episodes().get(1).progress();
        var otherProgress = f.catalog.single(f.other.id(), shared).episodes().get(1).progress();
        assertEquals(0.25, ownerProgress.position());
        assertEquals(2.0, otherProgress.position());
        assertTrue(otherProgress.finished());
        assertNull(f.catalog.single(f.root.id(), shared).episodes().get(1).progress());
        assertThrows(AuthException.class, () -> f.library.progress(f.owner, shared, first, f.data("position", -8.0)));
        assertEquals(ownerProgress, f.catalog.single(f.owner.id(), shared).episodes().get(1).progress());
        f.library.progress(f.other, shared, first, null);
        assertNull(f.catalog.single(f.other.id(), shared).episodes().get(1).progress());
        f.library.edit(f.root, shared, f.data("shared", false));
        assertEquals(1, f.catalog.library(f.owner).series().size());
        assertThrows(AuthException.class, () -> f.library.progress(f.owner, shared, first, f.data("position", 1.0)));
        var remaining = f.library.deleteEpisode(f.root, shared, second);
        assertEquals(1, remaining.episodes().get(0).order());
        assertEquals(first, remaining.episodes().get(0).id());
        f.library.delete(f.root, shared);
        f.library.delete(f.owner, mine);
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_progress"));
        f.retirement.sweep();
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_deletions"));
    }

    @Test
    void quotaAndUploadOffsetsAreSerializedAndCompletionIsIdempotent() throws Exception {
        checkConcurrency(f);
    }

    static void checkConcurrency(MediaFixture f) throws Exception {
        String key = f.series(f.owner, false);
        byte[] data = wav(1400);
        var request = f.data("requestId", MediaInput.newId(), "filename", "声.wav", "bytes", data.length);
        List<Integer> retried = race(() -> {
            f.uploads.begin(f.owner, key, request);
            return 200;
        });
        assertEquals(List.of(200, 200), retried);
        assertEquals(1, f.catalog.library(f.owner).uploads().size());
        assertEquals(data.length, f.catalog.quota(f.owner.id()).reservedBytes());
        f.uploads.cancel(f.owner, f.catalog.library(f.owner).uploads().get(0).id());
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_upload_requests"));
        // Each reservation fits alone but two exceed the 4 KiB quota.
        List<Integer> slots = race(() -> { f.begin(f.owner, key, data.length); return 200; });
        assertTrue(slots.contains(200) && slots.contains(413), slots.toString());
        String upload = f.catalog.library(f.owner).uploads().get(0).id();
        List<Integer> chunks = race(() -> { f.uploads.append(f.owner, upload, 0, data); return 200; });
        assertTrue(chunks.contains(200) && chunks.contains(409), chunks.toString());
        List<Integer> completions = race(() -> f.uploads.complete(f.owner, upload).episodes().size());
        assertEquals(List.of(1, 1), completions);
        assertEquals(data.length, f.catalog.quota(f.owner.id()).usedBytes());
        assertEquals(0, f.catalog.quota(f.owner.id()).reservedBytes());
        assertEquals(1, f.catalog.single(f.owner.id(), key).episodes().size());
        assertThrows(AuthException.class, () -> f.uploads.cancel(f.owner, upload));
        f.library.delete(f.owner, key);
        f.retirement.sweep();
    }

    private static List<Integer> race(Callable<Integer> call) throws Exception {
        var pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch ready = new CountDownLatch(2);
            Callable<Integer> start = () -> {
                ready.countDown();
                assertTrue(ready.await(5, TimeUnit.SECONDS));
                try { return call.call(); }
                catch (AuthException expected) { return expected.getStatus(); }
            };
            var first = pool.submit(start);
            var second = pool.submit(start);
            return List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void durableCatalogRestartsAfterPartialChunkAndRetainsProgress() throws Exception {
        String url = "jdbc:h2:file:" + path.resolve("database") + ";DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE";
        Path files = path.resolve("videos");
        MediaFixture old = new MediaFixture(new DriverManagerDataSource(url, "sa", ""), files, 4096);
        String key = old.series(old.owner, false);
        byte[] bytes = wav(512);
        String upload = old.begin(old.owner, key, bytes.length);
        old.uploads.append(old.owner, upload, 0, Arrays.copyOf(bytes, 123));
        old.db.execute("SHUTDOWN");

        MediaFixture next = new MediaFixture(new DriverManagerDataSource(url, "sa", ""), files, 4096);
        assertEquals(123, next.catalog.upload(next.owner.id(), upload).offset());
        next.uploads.append(next.owner, upload, 123, Arrays.copyOfRange(bytes, 123, bytes.length));
        next.uploads.complete(next.owner, upload);
        var seen = next.library.progress(next.owner, key, upload, next.data("position", 0.1, "duration", 1.5));
        next.db.execute("SHUTDOWN");

        MediaFixture reopened = new MediaFixture(new DriverManagerDataSource(url, "sa", ""), files, 4096);
        try {
            assertEquals(seen, reopened.catalog.single(reopened.owner.id(), key).episodes().get(0).progress());
            assertEquals(upload, reopened.uploads.complete(reopened.owner, upload).episodes().get(0).id());
            assertArrayEquals(bytes, Files.readAllBytes(files.resolve(upload + ".blob")));
        } finally {
            reopened.db.execute("SHUTDOWN");
        }
    }

    @Test
    void aReusedNumericIdInFreshDatabaseCannotSeePreviousFiles() {
        String key = f.series(f.owner, false);
        String episode = f.addEpisode(f.owner, key, wav(40));
        MediaFixture fresh = new MediaFixture(MediaFixture.memory(), path, 4096);
        try {
            assertEquals(f.owner.id(), fresh.owner.id());
            assertTrue(fresh.catalog.library(fresh.owner).series().isEmpty());
            assertThrows(AuthException.class, () -> fresh.catalog.episode(fresh.owner.id(), key, episode));
            fresh.retirement.sweep();
            assertTrue(Files.exists(path.resolve(episode + ".blob")));
        } finally {
            fresh.db.execute("SHUTDOWN");
        }
    }

    @Test
    void rollbackKeepsOriginalFilesAndFailedDeleteIsRetried() throws Exception {
        checkRetirement(f, path);
    }

    static void checkRetirement(MediaFixture f, Path path) throws Exception {
        String key = f.series(f.owner, false);
        byte[] data = wav(100);
        String id = f.addEpisode(f.owner, key, data);
        Path file = path.resolve(id + ".blob");
        f.tx.executeWithoutResult(outer -> {
            f.library.delete(f.owner, key);
            outer.setRollbackOnly();
        });
        assertArrayEquals(data, Files.readAllBytes(file));
        assertEquals(1, f.catalog.single(f.owner.id(), key).episodes().size());
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_deletions"));

        // A local filesystem error must not lose the deletion receipt.
        Files.delete(file);
        Files.createDirectory(file);
        Path obstacle = Files.writeString(file.resolve("lock"), "busy");
        f.library.delete(f.owner, key);
        f.retirement.sweep();
        assertEquals(1, f.catalog.number("SELECT COUNT(*) FROM media_deletions"));
        assertTrue(Files.isRegularFile(obstacle));
        Files.delete(obstacle);
        f.retirement.sweep();
        assertFalse(Files.exists(file));
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_deletions"));
    }

    @Test
    void failedChunkTransactionCanBeResentWithoutAppendingTwice() throws Exception {
        String key = f.series(f.owner, false);
        byte[] bytes = wav(100);
        String upload = f.begin(f.owner, key, bytes.length);
        f.uploads.append(f.owner, upload, 0, Arrays.copyOf(bytes, 40));
        f.tx.executeWithoutResult(status -> {
            f.uploads.append(f.owner, upload, 40, new byte[100]);
            status.setRollbackOnly();
        });
        assertEquals(40, f.catalog.upload(f.owner.id(), upload).offset());
        assertEquals(40, f.uploads.status(f.owner, upload).proof().offset());
        f.uploads.append(f.owner, upload, 40, Arrays.copyOfRange(bytes, 40, bytes.length));
        f.uploads.complete(f.owner, upload);
        assertArrayEquals(bytes, Files.readAllBytes(path.resolve(upload + ".blob")));
    }

    @Test
    void expiryReleasesOnlyStaleFragmentsWithoutInspectingLiveFilesOrForeignPaths() throws Exception {
        String key = f.series(f.owner, false);
        String episode = f.addEpisode(f.owner, key, wav(150));
        String pending = f.begin(f.owner, key, 500);
        String expired = f.begin(f.owner, key, 500);
        f.uploads.append(f.owner, pending, 0, new byte[]{42});
        f.uploads.append(f.owner, expired, 0, new byte[]{41});
        Path unrelated = Files.write(path.resolve("other.blob"), new byte[1]);
        f.db.update("UPDATE media_uploads SET updated_ms=0 WHERE id=?", expired);
        assertThrows(AuthException.class, () -> f.catalog.upload(f.owner.id(), expired));
        assertEquals(500, f.catalog.quota(f.owner.id()).reservedBytes());
        assertEquals(1, f.catalog.library(f.owner).uploads().size());
        f.retirement.sweep();
        assertFalse(Files.exists(path.resolve(expired + ".blob")));
        assertTrue(Files.exists(path.resolve(pending + ".blob")));
        assertTrue(Files.exists(path.resolve(episode + ".blob")));
        assertTrue(Files.exists(unrelated));
        assertEquals(1, f.catalog.number("SELECT COUNT(*) FROM media_uploads"));
        f.uploads.cancel(f.owner, pending);
        assertEquals(0, f.catalog.quota(f.owner.id()).reservedBytes());
    }

    @Test
    void extensionAndStoragePermissionsAreEnforcedBeforePublication() throws Exception {
        String key = f.series(f.owner, false);
        for (String name : List.of("../cast.mp4", "invalid.html", "a/b.wav", "bad\\name.ogg", ".m4a")) {
            assertThrows(AuthException.class, () -> f.uploads.begin(f.owner, key, f.data("filename", name, "bytes", 30)));
        }
        String corrupt = f.begin(f.owner, key, 100);
        f.uploads.append(f.owner, corrupt, 0, new byte[100]);
        assertThrows(AuthException.class, () -> f.uploads.complete(f.owner, corrupt));
        assertTrue(f.catalog.single(f.owner.id(), key).episodes().isEmpty());
        f.uploads.cancel(f.owner, corrupt);
        assertEquals(0, f.catalog.quota(f.owner.id()).reservedBytes());

        String job = f.begin(f.owner, key, 300);
        Path unrelated = Files.writeString(path.resolve("keep"), "unchanged");
        Path symlink = Files.createSymbolicLink(path.resolve(job + ".blob"), unrelated);
        assertThrows(AuthException.class, () -> f.uploads.append(f.owner, job, 0, new byte[]{0}));
        assertThrows(AuthException.class, () -> f.files.open(job, 9));
        assertThrows(AuthException.class, () -> f.files.open("../keep", 9));
        assertEquals("unchanged", Files.readString(unrelated));
        Files.delete(symlink);
        f.uploads.cancel(f.owner, job);
    }
}
