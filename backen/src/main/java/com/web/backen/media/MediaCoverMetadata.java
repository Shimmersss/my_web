package com.web.backen.media;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Set;

import static com.web.backen.media.MediaInput.invalid;

/**
 * Project a public cover without exposing a camera's EXIF data, comments, embedded thumbnails
 * or text profiles. Only use a fresh JDBC byte array. Compact the retained compressed chunks
 * in place, without decoding the pixels, replacing the owner's stored cover or changing formats.
 */
final class MediaCoverMetadata {
    private static final Set<String> PNG = Set.of(
            "IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "acTL", "fcTL", "fdAT");
    private static final Set<String> WEBP = Set.of("VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF");
    private final byte[] data;
    private int write;

    private MediaCoverMetadata(byte[] data) {
        this.data = data;
    }

    static byte[] publicView(byte[] data, String mime) {
        if (data == null || data.length > MediaFiles.COVER || !MediaFormats.cover(data).equals(mime)) {
            throw invalid("封面格式无效");
        }
        var projection = new MediaCoverMetadata(data);
        if ("image/jpeg".equals(mime)) projection.jpeg();
        else projection.chunks("image/webp".equals(mime));
        return projection.write == data.length ? data : Arrays.copyOf(data, projection.write);
    }

    private void keep(int start, int end) {
        if (write != start) System.arraycopy(data, start, data, write, end - start);
        write += end - start;
    }

    private int u(int i) { return data[i] & 255; }

    /** PNG lengths exclude the CRC. RIFF lengths exclude a possible padding byte. */
    private void chunks(boolean riff) {
        int offset = riff ? 12 : 8;
        keep(0, offset);
        int budget = 16384;
        boolean image = false;
        while (offset < data.length) {
            int overhead = riff ? 8 : 12;
            if (--budget < 0 || data.length - offset < overhead) throw invalid("封面分段不完整");
            String type = new String(data, offset + (riff ? 0 : 4), 4, StandardCharsets.US_ASCII);
            int size = 0;
            for (int i = 0; i < 4; i++) size = size << 8 | u(offset + (riff ? 7 - i : i));
            if (size < 0 || size > data.length - offset - overhead) throw invalid("封面分段长度无效");
            int end = offset + overhead + size + (riff ? size & 1 : 0);
            if (end > data.length) throw invalid("封面分段不完整");
            if (riff && "VP8X".equals(type)) {
                if (size != 10) throw invalid("WebP 头部无效");
                data[offset + 8] &= (byte) ~0x2c; // ICC, EXIF and XMP presence flags.
            }
            if (riff ? WEBP.contains(type) : PNG.contains(type)) {
                keep(offset, end);
                if (size > 0 && ("VP8 ".equals(type) || "VP8L".equals(type) || "ANMF".equals(type)
                        || "IDAT".equals(type))) image = true;
            }
            offset = end;
            if (!riff && "IEND".equals(type)) break;
        }
        if (!image || offset != data.length) throw invalid("封面图像数据无效");
        if (riff) {
            for (int i = 0; i < 4; i++) data[4 + i] = (byte) ((write - 8) >>> (8 * i));
        }
    }

    /** Walk marker boundaries between scans, preserving escaped bytes and restart markers. */
    private void jpeg() {
        int at = 2;
        keep(0, at); // SOI
        int budget = 16384;
        boolean scan = false;
        while (at < data.length) {
            if (--budget < 0 || u(at) != 255) throw invalid("JPEG 标记无效");
            int marker = at;
            while (at < data.length && u(at) == 255) at++;
            if (at == data.length) break;
            int type = u(at++);
            if (type == 217) {
                if (!scan) break;
                keep(marker, at);
                return;
            }
            if (data.length - at < 2) break;
            int size = (u(at) << 8) | u(at + 1);
            if (size < 2 || size > data.length - at) break;
            int end = at + size;
            boolean app = type >= 224 && type <= 239;
            boolean standardHeader = (type == 224 && size == 16 && has(at + 2, "JFIF\u0000"))
                    || (type == 238 && size == 14 && has(at + 2, "Adobe"));
            if (type != 254 && (!app || standardHeader)) keep(marker, end);
            at = end;
            if (type == 218) { // SOS
                scan = true;
                while (at + 1 < data.length) {
                    if (u(at) != 255) {
                        at++;
                        continue;
                    }
                    int code = u(at + 1);
                    if (code != 0 && (code < 208 || code > 215)) break;
                    at += 2;
                }
                keep(end, at);
            }
        }
        throw invalid("JPEG 图像不完整");
    }

    private boolean has(int at, String value) {
        for (int i = 0; i < value.length(); i++) if (u(at + i) != value.charAt(i)) return false;
        return true;
    }
}
