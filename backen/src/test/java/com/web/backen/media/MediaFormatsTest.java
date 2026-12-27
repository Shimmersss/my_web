package com.web.backen.media;

import com.web.backen.auth.AuthException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

import static com.web.backen.media.MediaFixture.wav;
import static java.nio.charset.StandardCharsets.US_ASCII;
import static org.junit.jupiter.api.Assertions.*;

class MediaFormatsTest {
    @TempDir Path files;

    @Test
    void coverBoundsAreCheckedBeforeServingUntrustedImageDimensions() throws IOException {
        var source = new BufferedImage(5, 4, BufferedImage.TYPE_INT_RGB);
        for (String format : List.of("jpeg", "png")) {
            var out = new ByteArrayOutputStream();
            assertTrue(ImageIO.write(source, format, out));
            byte[] data = out.toByteArray();
            assertEquals("image/" + format, MediaFormats.cover(data));
            assertThrows(AuthException.class, () -> MediaFormats.cover(Arrays.copyOf(data, data.length - 8)));
            if (format.equals("png")) {
                ByteBuffer.wrap(data).position(16).putInt(6000).putInt(6000);
                assertThrows(AuthException.class, () -> MediaFormats.cover(data));
            }
        }
        for (String type : List.of("GIF89a", "<svg></svg>", "webp", "<html>")) {
            assertThrows(AuthException.class, () -> MediaFormats.cover(type.getBytes(US_ASCII)));
        }
    }

    private String mime(String filename, byte[] source) throws IOException {
        try (FileChannel file = FileChannel.open(Files.write(files.resolve("input"), source))) {
            return MediaFormats.media(filename, file);
        }
    }

    @Test
    void wavePayloadAndContainerLengthsCannotExceedTheRecordedBytes() throws IOException {
        byte[] audio = wav(64);
        assertEquals("audio/wav", mime("声.WAV", audio));
        assertThrows(AuthException.class, () -> mime("声.mp4", audio));
        assertThrows(AuthException.class, () -> mime("声.wav", Arrays.copyOf(audio, audio.length - 1)));
        assertThrows(AuthException.class, () -> mime("空.wav", wav(0)));
        audio[40] = (byte) 200;
        assertThrows(AuthException.class, () -> mime("声.wav", audio));
    }

    @Test
    void malformedMediaWithAFileSignatureOrTruncatedTrackIsRejected() {
        byte[] truncatedMovie = ByteBuffer.allocate(28)
                .putInt(16).put("ftypisom".getBytes(US_ASCII)).putInt(0)
                .putInt(1).put("moov".getBytes(US_ASCII)).putInt(12).array();
        assertThrows(AuthException.class, () -> mime("短.mp4", truncatedMovie));
        assertThrows(AuthException.class, () -> mime("短.m4a", truncatedMovie));
        byte[] misplacedOggHeader = ByteBuffer.allocate(32)
                .put("OggS".getBytes(US_ASCII)).position(20).put("OpusHead".getBytes(US_ASCII)).array();
        assertThrows(AuthException.class, () -> mime("短.ogg", misplacedOggHeader));
        byte[] tag = ByteBuffer.allocate(30).put("ID3".getBytes(US_ASCII)).position(6).putInt(80).array();
        assertThrows(AuthException.class, () -> mime("短.mp3", tag));
        assertThrows(AuthException.class, () -> mime("短.webm", new byte[24]));
    }
}
