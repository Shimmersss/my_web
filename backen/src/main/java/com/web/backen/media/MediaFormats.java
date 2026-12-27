package com.web.backen.media;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

import static com.web.backen.media.MediaInput.invalid;

/**
 * Container checks only. Never run an external decoder on an upload, never reflect the client's MIME
 * type, and never serve a generic download. Codec playback remains a capability of the user's browser.
 */
public final class MediaFormats {
    private static final Set<String> FORMATS = Set.of("mp4", "m4v", "m4a", "webm", "mp3", "ogg", "wav");
    private static final int SNIFF_SIZE = 64 * 1024;

    private MediaFormats() {}

    static String extension(String name) {
        int dot = name.lastIndexOf('.');
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (dot < 1 || name.contains("/") || name.contains("\\") || !FORMATS.contains(ext)) {
            throw invalid("支持 MP4、M4V、WebM、MP3、M4A、OGG 或 WAV 文件");
        }
        return ext;
    }

    static String media(String name, FileChannel source) throws IOException {
        String ext = extension(name);
        if ("mp4".equals(ext) || "m4v".equals(ext) || "m4a".equals(ext)) {
            return new IsoReader(source).mime(ext);
        }
        byte[] b = read(source, 0, (int) Math.min(source.size(), SNIFF_SIZE));
        if (b.length >= 24) {
            String sample = new String(b, StandardCharsets.ISO_8859_1);
            if (ext.equals("webm") && big(b, 0) == 0x1a45dfa3 && sample.contains("webm")
                    && sample.contains("\u0018S\u0080g")) {
                if (sample.contains("V_VP8") || sample.contains("V_VP9") || sample.contains("V_AV1")) {
                    return "video/webm";
                }
                if (sample.contains("A_OPUS") || sample.contains("A_VORBIS")) return "audio/webm";
            }
            if (ext.equals("ogg") && oggAudio(b)) return "audio/ogg";
            if (ext.equals("wav") && wave(source, b)) return "audio/wav";
            if (ext.equals("mp3") && mp3Frame(source, b)) return "audio/mpeg";
        }
        throw invalid("扩展名与音视频内容不符或文件不完整");
    }

    /** The codec signature starts at the first Ogg packet, after the page's lacing values. */
    private static boolean oggAudio(byte[] b) {
        if (b.length < 28 || !at(b, 0, "OggS") || b[4] != 0 || (b[5] & 2) == 0) return false;
        int start = 27 + u(b[26]);
        if (start <= 27 || start >= b.length) return false;
        int length = 0;
        for (int i = 27; i < start; i++) length += u(b[i]);
        if (length < 8 || length > b.length - start) return false;
        return at(b, start, "OpusHead") || at(b, start, "\u0001vorbis") || at(b, start, "\u007fFLAC");
    }

    /** Skip optional metadata by length. Never accept a truncated data chunk as a complete recording. */
    private static boolean wave(FileChannel file, byte[] b) throws IOException {
        if (!at(b, 0, "RIFF") || !at(b, 8, "WAVE")) return false;
        long end = Integer.toUnsignedLong(little(b, 4, 4)) + 8;
        if (end > file.size()) return false;
        long offset = 12;
        boolean format = false;
        for (int i = 0; i < 512 && end - offset >= 8; i++) {
            byte[] chunk = read(file, offset, 8);
            offset += 8;
            long length = Integer.toUnsignedLong(little(chunk, 4, 4));
            if (length > end - offset) return false;
            if (at(chunk, 0, "fmt ")) {
                if (length < 16) return false;
                byte[] fmt = read(file, offset, 16);
                format = little(fmt, 0, 2) > 0 && little(fmt, 2, 2) > 0
                        && little(fmt, 4, 4) > 0 && little(fmt, 12, 2) > 0;
            }
            if (at(chunk, 0, "data")) return format && length > 0;
            offset += length + (length & 1);
        }
        return false;
    }

    private static boolean mp3Frame(FileChannel source, byte[] b) throws IOException {
        if (at(b, 0, "ID3")) {
            int size = 0;
            for (int i = 6; i < 10; i++) {
                if (b[i] < 0) return false;
                size = (size << 7) + b[i];
            }
            long offset = size + 10L;
            if (offset + 4 >= source.size()) return false;
            b = read(source, offset, (int) Math.min(512, source.size() - offset));
        }
        for (int i = 0; i + 3 < b.length && i < 256; i++) {
            int value = big(b, i);
            if ((value & 0xffe00000) == 0xffe00000 && ((value >>> 19) & 3) != 1
                    && ((value >>> 17) & 3) == 1 && ((value >>> 10) & 3) != 3
                    && ((value >>> 12) & 15) != 15) return true;
        }
        return false;
    }

    private static byte[] read(FileChannel file, long offset, int length) throws IOException {
        ByteBuffer bytes = ByteBuffer.allocate(length);
        while (bytes.hasRemaining()) {
            if (file.read(bytes, offset + bytes.position()) <= 0) throw invalid("无法读取完整的媒体文件");
        }
        return bytes.array();
    }

    /** Seek over mdat without loading it. A trailing moov is common for camera originals. */
    private static final class IsoReader {
        private final FileChannel file;
        private int budget = 8192;
        private boolean ftyp;
        private boolean movie;
        private boolean data;
        private boolean video;
        private boolean audio;

        private IsoReader(FileChannel file) {
            this.file = file;
        }

        private String mime(String extension) throws IOException {
            boxes("root", 0, file.size());
            if (ftyp && movie && data) {
                if (video && !"m4a".equals(extension)) return "video/mp4";
                if (audio && !video && !"m4v".equals(extension)) return "audio/mp4";
            }
            throw invalid("未找到完整的 MP4 轨道和媒体数据");
        }

        private void boxes(String container, long start, long end) throws IOException {
            long p = start;
            while (p < end) {
                if (--budget < 0 || end - p < 8) throw invalid("MP4 结构不完整或过于复杂");
                byte[] header = read(file, p, 8);
                long length = Integer.toUnsignedLong(big(header, 0));
                String type = new String(header, 4, 4, StandardCharsets.ISO_8859_1);
                int head = 8;
                if (length == 1) {
                    if (end - p < 16) throw invalid("MP4 数据截断");
                    length = ByteBuffer.wrap(read(file, p + 8, 8)).getLong();
                    head = 16;
                } else if (length == 0) {
                    length = end - p;
                }
                if (length < head || length > end - p) throw invalid("MP4 数据长度无效");
                long payload = p + head;
                if ("root".equals(container)) {
                    if (p == 0 && "ftyp".equals(type) && length - head >= 8) ftyp = true;
                    if ("mdat".equals(type) && length > head) data = true;
                    if ("moov".equals(type)) {
                        movie = true;
                        boxes(type, payload, p + length);
                    }
                } else if (("moov".equals(container) && "trak".equals(type))
                        || ("trak".equals(container) && "mdia".equals(type))) {
                    boxes(type, payload, p + length);
                } else if ("mdia".equals(container) && "hdlr".equals(type) && length - head >= 12) {
                    String track = new String(read(file, payload + 8, 4), StandardCharsets.US_ASCII);
                    video |= "vide".equals(track);
                    audio |= "soun".equals(track);
                }
                p += length;
            }
        }
    }

    public static String cover(byte[] b) {
        if (b.length >= 45 && big(b, 0) == 0x89504e47 && big(b, 4) == 0x0d0a1a0a
                && big(b, 8) == 13 && at(b, 12, "IHDR") && at(b, b.length - 8, "IEND")) {
            return dimensions("image/png", big(b, 16), big(b, 20));
        }
        if (b.length >= 30 && at(b, 0, "RIFF") && at(b, 8, "WEBP") && little(b, 4, 4) == b.length - 8) {
            if (at(b, 12, "VP8X")) {
                return dimensions("image/webp", 1 + little(b, 24, 3), 1 + little(b, 27, 3));
            }
            if (at(b, 12, "VP8 ") && little(b, 23, 3) == 0x2a019d) {
                return dimensions("image/webp", little(b, 26, 2) & 16383, little(b, 28, 2) & 16383);
            }
            if (at(b, 12, "VP8L") && b[20] == 0x2f) {
                int bits = little(b, 21, 4);
                return dimensions("image/webp", (bits & 16383) + 1, ((bits >>> 14) & 16383) + 1);
            }
        }
        int n = b.length;
        if (n >= 14 && u(b[0]) == 255 && u(b[1]) == 216 && u(b[n - 2]) == 255 && u(b[n - 1]) == 217) {
            int i = 2;
            while (i + 9 < n && u(b[i]) == 255) {
                int marker = u(b[i + 1]);
                if (marker == 255) { i++; continue; }
                int size = 256 * u(b[i + 2]) + u(b[i + 3]);
                if (size < 2 || i + 2 + size > n || marker == 218) break;
                if ((marker == 192 || marker == 193 || marker == 194) && size >= 8) {
                    return dimensions("image/jpeg", 256 * u(b[i + 7]) + u(b[i + 8]),
                            256 * u(b[i + 5]) + u(b[i + 6]));
                }
                i += 2 + size;
            }
        }
        throw invalid("请选择完整的 JPEG、PNG 或 WebP 封面");
    }

    private static String dimensions(String type, int width, int height) {
        if (width < 1 || height < 1 || width > 8192 || height > 8192 || (long) width * height > 25_000_000) {
            throw invalid("封面分辨率过大或尺寸无效");
        }
        return type;
    }

    private static int u(byte b) { return b & 255; }
    private static int big(byte[] b, int i) { return ByteBuffer.wrap(b, i, 4).getInt(); }

    private static int little(byte[] b, int start, int count) {
        int result = 0;
        for (int i = count - 1; i >= 0; i--) result = (result << 8) | u(b[start + i]);
        return result;
    }

    private static boolean at(byte[] b, int offset, String ascii) {
        if (offset < 0 || b.length - offset < ascii.length()) return false;
        for (int i = 0; i < ascii.length(); i++) if (b[offset + i] != ascii.charAt(i)) return false;
        return true;
    }
}
