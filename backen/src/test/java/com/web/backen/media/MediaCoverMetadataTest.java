package com.web.backen.media;

import com.web.backen.auth.AuthException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.zip.CRC32;

import static java.nio.charset.StandardCharsets.US_ASCII;
import static org.junit.jupiter.api.Assertions.*;

class MediaCoverMetadataTest {
    @TempDir Path path;
    private static final byte[] NOTE = "Exif\u0000\u0000Private-test-note".getBytes(US_ASCII);

    @Test
    void sharedJpegPngAndWebpPreservePixelsAndOriginalOwnersBytesWhileRemovingPrivateMetadata() throws IOException {
        MediaFixture f = new MediaFixture(MediaFixture.memory(), path, 8192);
        try {
            checkShared(f);
        } finally {
            f.db.execute("SHUTDOWN");
        }
    }

    static void checkShared(MediaFixture f) throws IOException {
        String key = f.series(f.root, false);
        for (String type : List.of("jpeg", "png", "webp")) {
            String mime = "image/" + type;
            byte[] clean = type.equals("webp") ? webp(false) : still(type);
            byte[] supplied = switch (type) {
                case "webp" -> webp(true);
                case "png" -> insert(clean, 33, pngChunk("eXIf"), pngChunk("iTXt"));
                default -> insert(insert(clean, clean.length - 2, jpegMarker(254)), 2, jpegMarker(225));
            };
            assertTrue(new String(supplied, US_ASCII).contains("Private-test-note"));
            f.library.cover(f.root, key, supplied.clone(), mime);
            f.library.edit(f.root, key, f.data("shared", true));
            var projected = f.catalog.cover(f.other.id(), key);
            assertEquals(mime, projected.mime());
            assertEquals(clean.length, projected.bytes());
            assertArrayEquals(clean, projected.image());
            assertEquals(mime, MediaFormats.cover(projected.image()));
            if (!type.equals("webp")) assertEquals(4, ImageIO.read(new ByteArrayInputStream(projected.image())).getWidth());
            var original = f.catalog.cover(f.root.id(), key);
            assertArrayEquals(supplied, original.image());
            assertNotEquals(projected.id(), original.id());
            f.library.edit(f.root, key, f.data("shared", false));
            assertThrows(AuthException.class, () -> f.catalog.cover(f.other.id(), key));
        }
        f.library.delete(f.root, key);
    }

    @Test
    void unsupportedLengthsFailClosed() throws IOException {
        byte[] badPng = still("png");
        ByteBuffer.wrap(badPng).putInt(33, Integer.MAX_VALUE);
        assertThrows(AuthException.class, () -> MediaCoverMetadata.publicView(badPng, "image/png"));
        byte[] badWebp = webp(false);
        ByteBuffer.wrap(badWebp).order(ByteOrder.LITTLE_ENDIAN).putInt(16, Integer.MAX_VALUE);
        assertThrows(AuthException.class, () -> MediaCoverMetadata.publicView(badWebp, "image/webp"));
    }

    private static byte[] still(String type) throws IOException {
        var out = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB), type, out));
        return out.toByteArray();
    }

    private static byte[] insert(byte[] image, int at, byte[]... segments) {
        var buffer = new ByteArrayOutputStream();
        buffer.write(image, 0, at);
        for (byte[] segment : segments) buffer.writeBytes(segment);
        buffer.write(image, at, image.length - at);
        return buffer.toByteArray();
    }

    private static byte[] jpegMarker(int kind) {
        return ByteBuffer.allocate(4 + NOTE.length).put((byte) 255).put((byte) kind)
                .putShort((short) (NOTE.length + 2)).put(NOTE).array();
    }

    private static byte[] pngChunk(String type) {
        CRC32 crc = new CRC32();
        crc.update(type.getBytes(US_ASCII));
        crc.update(NOTE);
        return ByteBuffer.allocate(12 + NOTE.length).putInt(NOTE.length)
                .put(type.getBytes(US_ASCII)).put(NOTE).putInt((int) crc.getValue()).array();
    }

    private static byte[] webp(boolean metadata) {
        // VP8 chunk of a 4 x 4 solid navy canvas encoded locally.
        byte[] frame = Base64.getDecoder().decode(
                "VlA4ICwAAACQAQCdASoEAAQAAQAcJaACdLoAA5gA/v1jx//dk//tk//tk/94zw2qsloAAA==");
        int size = 30 + frame.length + (metadata ? 8 + NOTE.length + (NOTE.length & 1) : 0);
        ByteBuffer out = ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN);
        out.put("RIFF".getBytes(US_ASCII)).putInt(size - 8).put("WEBPVP8X".getBytes(US_ASCII)).putInt(10)
                .putInt(metadata ? 8 : 0).put(new byte[]{3, 0, 0, 3, 0, 0}).put(frame);
        if (metadata) out.put("EXIF".getBytes(US_ASCII)).putInt(NOTE.length).put(NOTE);
        return out.array();
    }
}
