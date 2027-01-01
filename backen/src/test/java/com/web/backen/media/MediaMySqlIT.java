package com.web.backen.media;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Path;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

/** Run explicitly against a disposable, loopback-only database server. */
class MediaMySqlIT {
    @TempDir Path directory;

    @Test
    void migrationsQuotaLocksReorderingCascadesAndRecovery() throws Exception {
        String url = Objects.requireNonNull(System.getenv("WEB_TEST_MYSQL_URL"));
        Matcher match = Pattern.compile("jdbc:mysql://127\\.0\\.0\\.1:(\\d+)/(?:\\?.*)?").matcher(url);
        assertTrue(match.matches(), "需要独立的本机测试库实例");
        String user = Objects.requireNonNull(System.getenv("WEB_TEST_MYSQL_USER"));
        String pass = Objects.requireNonNull(System.getenv("WEB_TEST_MYSQL_PASSWORD"));
        String server = "jdbc:mysql://127.0.0.1:" + match.group(1) + "/";
        String options = "?useSSL=false&allowPublicKeyRetrieval=true&characterEncoding=UTF-8";
        JdbcTemplate admin = new JdbcTemplate(new DriverManagerDataSource(server + options, user, pass));
        String database = "web_workbench_media_" + UUID.randomUUID().toString().replace("-", "");
        admin.execute("CREATE DATABASE " + database + " CHARACTER SET utf8mb4");
        var ds = new DriverManagerDataSource(server + database + options, user, pass);
        MediaFixture f = new MediaFixture(ds, directory, 4096);
        new MediaSchema(f.db).migrate();
        MediaLibraryTest.checkSharing(f);
        MediaLibraryTest.checkConcurrency(f);
        MediaLibraryTest.checkRetirement(f, directory);
        MediaLibraryTest.checkRoleChange(f, directory);
        MediaLibraryTest.checkCitation(f);
        MediaCoverMetadataTest.checkShared(f);
        String series = f.series(f.owner, false);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(16, 16, BufferedImage.TYPE_INT_RGB), "png", bytes);
        f.library.cover(f.owner, series, bytes.toByteArray(), "image/png");
        assertArrayEquals(bytes.toByteArray(), f.catalog.cover(f.owner.id(), series).image());
        assertNull(f.library.cover(f.owner, series, null, null).coverUrl());
        assertTrue(f.library.delete(f.owner, series));
        assertEquals(0, f.catalog.quota(f.owner.id()).usedBytes());
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_episodes"));
        var storage = directory.resolve("private-cache");
        MediaVideoCopiesTest.checkCopy(new MediaFixture(ds, storage, 8 * 1024 * 1024L), storage);
        assertEquals(0, f.catalog.number("SELECT COUNT(*) FROM media_video_copies"));
        System.out.println("Media MySQL test passed on an isolated, empty test schema.");
    }
}
