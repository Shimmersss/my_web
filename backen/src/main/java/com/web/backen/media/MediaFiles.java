package com.web.backen.media;

import com.web.backen.auth.AuthException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.FileAttribute;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;

import static com.web.backen.media.MediaInput.id;
import static com.web.backen.media.MediaInput.missing;

/**
 * Files stay at one private, opaque path from the first chunk to retirement. A committed SQL
 * episode is the only publication step, so there is no rename gap or partially visible stream.
 */
@Component
class MediaFiles {
    static final int CHUNK = 1024 * 1024;
    static final int COVER = 5 * 1024 * 1024;
    static final int PROOF_BLOCK = 4 * 1024 * 1024;
    private static final FileAttribute<?>[] PRIVATE_DIRECTORY = permissions("rwx------");
    private static final FileAttribute<?>[] PRIVATE_FILE = permissions("rw-------");

    private final Path directory;
    private final long reserve;
    final long maxBytes;
    final long maxFileBytes;

    MediaFiles(@Value("${media.storage-dir:${MEDIA_STORAGE_DIR:../.run/media-library}}") String directory,
               @Value("${media.max-bytes:${MEDIA_MAX_BYTES:2147483648}}") long maxBytes,
               @Value("${media.max-file-bytes:${MEDIA_MAX_FILE_BYTES:1073741824}}") long maxFileBytes,
               @Value("${media.min-free-bytes:${MEDIA_MIN_FREE_BYTES:536870912}}") long reserve) {
        if (maxBytes < 1 || maxFileBytes < 1 || reserve < 0 || directory.isBlank()) {
            throw new IllegalArgumentException("放映馆存储配置无效");
        }
        this.directory = Path.of(directory).toAbsolutePath().normalize();
        this.maxBytes = maxBytes;
        this.maxFileBytes = Math.min(maxBytes, maxFileBytes);
        this.reserve = reserve;
    }

    private Path path(String key) {
        if (Files.isSymbolicLink(directory)) throw unavailable();
        return directory.resolve(id(key) + ".blob");
    }

    // Set permissions at creation. Never rewrite existing directories or the operator's ACLs.
    private static FileAttribute<?>[] permissions(String mode) {
        if (!FileSystems.getDefault().supportedFileAttributeViews().contains("posix")) return new FileAttribute<?>[0];
        return new FileAttribute<?>[]{PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString(mode))};
    }

    void requireSpace(long additional, long outstanding) {
        try {
            Files.createDirectories(directory, PRIVATE_DIRECTORY);
            if (Files.isSymbolicLink(directory)) throw unavailable();
            long free = Files.getFileStore(directory).getUsableSpace();
            if (free < reserve || free - reserve < additional || free - reserve - additional < outstanding) {
                throw new AuthException(507, "放映馆磁盘可用空间不足");
            }
        } catch (IOException ex) {
            throw unavailable();
        }
    }

    void append(String key, long offset, byte[] bytes) {
        requireSpace(bytes.length, 0);
        Path file = path(key);
        try (FileChannel channel = offset == 0
                ? FileChannel.open(file, Set.of(StandardOpenOption.CREATE, StandardOpenOption.WRITE,
                        LinkOption.NOFOLLOW_LINKS), PRIVATE_FILE)
                : FileChannel.open(file, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS)) {
            if (channel.size() < offset) throw new AuthException(409, "分片文件缺失，请取消后重新上传");
            // A process exit after fsync but before the SQL commit can leave an unacknowledged suffix.
            channel.truncate(offset);
            channel.position(offset);
            ByteBuffer buf = ByteBuffer.wrap(bytes);
            while (buf.hasRemaining()) channel.write(buf);
            channel.force(true);
        } catch (IOException ex) {
            throw unavailable();
        }
    }

    String inspect(MediaModels.Upload upload) {
        return inspect(upload.id(), upload.bytes(), upload.filename());
    }

    String inspect(String id, long bytes, String filename) {
        try (FileChannel file = open(id, bytes)) {
            return MediaFormats.media(filename, file);
        } catch (IOException ex) {
            throw unavailable();
        }
    }

    FileChannel open(String key, long expectedBytes) {
        return open(key, expectedBytes, false);
    }

    private FileChannel open(String key, long expectedBytes, boolean allowUncommittedTail) {
        Path file = path(key);
        if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) throw missing();
        try {
            FileChannel channel = FileChannel.open(file, StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS);
            try {
                long actual = channel.size();
                if (actual < expectedBytes || (!allowUncommittedTail && actual > expectedBytes)) throw unavailable();
                return channel;
            } catch (IOException | RuntimeException e) {
                channel.close();
                throw e;
            }
        } catch (IOException ex) {
            throw unavailable();
        }
    }

    /** Read every acknowledged byte, independently of transport chunk boundaries, with a 64 KiB buffer. */
    MediaModels.Proof proof(MediaModels.Upload upload) {
        long remaining = upload.offset();
        try (FileChannel input = open(upload.id(), remaining, true)) {
            List<String> hashes = new ArrayList<>();
            ByteBuffer buffer = ByteBuffer.allocate(64 * 1024);
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            while (remaining > 0) {
                int block = (int) Math.min(PROOF_BLOCK, remaining);
                remaining -= block;
                while (block > 0) {
                    buffer.clear().limit(Math.min(buffer.capacity(), block));
                    int count = input.read(buffer);
                    if (count <= 0) throw unavailable();
                    digest.update(buffer.array(), 0, count);
                    block -= count;
                }
                hashes.add(HexFormat.of().formatHex(digest.digest()));
            }
            return new MediaModels.Proof(upload.offset(), PROOF_BLOCK, hashes);
        } catch (IOException e) {
            throw unavailable();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    boolean retire(String key) {
        try {
            Files.deleteIfExists(path(key));
            return true;
        } catch (IOException | AuthException e) {
            return false;
        }
    }

    private static AuthException unavailable() {
        return new AuthException(503, "媒体文件暂时不可用，请稍后重试");
    }
}
