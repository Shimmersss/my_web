package com.web.backen.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.AuthExceptionHandler;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import com.web.backen.config.AuthConfig;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Path;
import java.util.UUID;

import static java.nio.charset.StandardCharsets.US_ASCII;

final class MediaFixture {
    final ObjectMapper json = new ObjectMapper();
    final JdbcTemplate db;
    final TransactionTemplate tx;
    final MediaCatalog catalog;
    final MediaRetirement retirement;
    final MediaLibrary library;
    final MediaUploads uploads;
    final MediaFiles files;
    final AuthService auth;
    final AuthUser owner;
    final AuthUser other;
    final AuthUser root;
    final AuthUser trial;

    static DriverManagerDataSource memory() {
        return new DriverManagerDataSource("jdbc:h2:mem:media_" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", "");
    }

    MediaFixture(DriverManagerDataSource ds, Path path, long quota) {
        new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(ds);
        db = new JdbcTemplate(ds);
        tx = new TransactionTemplate(new DataSourceTransactionManager(ds));
        new MediaSchema(db).migrate();
        if (db.queryForObject("SELECT COUNT(*) FROM users", Integer.class) == 0) {
            db.update("""
                    INSERT INTO users(id,username,password_hash,role,credits) VALUES
                    (1,'owner','x','USER',10),(2,'viewer','x','USER',10),
                    (3,'publisher','x','ROOT',10),(4,'trial','x','MATCHMAKING_TRIAL',0)
                    """);
        }
        files = new MediaFiles(path.toString(), quota, quota, 0);
        catalog = new MediaCatalog(db, tx, files);
        retirement = new MediaRetirement(catalog, db, files);
        library = new MediaLibrary(catalog, db, retirement);
        uploads = new MediaUploads(catalog, db, files, retirement);
        auth = new AuthService(db, new AuthConfig());
        owner = auth.refreshUser(1);
        other = auth.refreshUser(2);
        root = auth.refreshUser(3);
        trial = auth.refreshUser(4);
    }

    MockMvc http() {
        var controller = new MediaController(auth, catalog, library, uploads, new MediaStreaming(files), json);
        return MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new AuthExceptionHandler()).build();
    }

    JsonNode data(Object... values) {
        var body = json.createObjectNode();
        for (int i = 0; i < values.length; i += 2) body.set((String) values[i], json.valueToTree(values[i + 1]));
        return body;
    }

    String series(AuthUser user, boolean visible) {
        return library.create(user, data("title", "海风与鸟鸣", "shared", visible, "kind", "audio")).id();
    }

    String begin(AuthUser user, String key, long bytes) {
        return uploads.begin(user, key, data("filename", "无声.wav", "bytes", bytes, "duration", 0.2)).id();
    }

    String addEpisode(AuthUser user, String key, byte[] media) {
        String upload = begin(user, key, media.length);
        uploads.append(user, upload, 0, media);
        uploads.complete(user, upload);
        return upload;
    }

    // Real mono 8 kHz / 16-bit silent PCM. Playback can be checked without a codec dependency.
    static byte[] wav(int samples) {
        int bytes = samples * 2;
        return ByteBuffer.allocate(44 + bytes).order(ByteOrder.LITTLE_ENDIAN)
                .put("RIFF".getBytes(US_ASCII)).putInt(36 + bytes).put("WAVEfmt ".getBytes(US_ASCII))
                .putInt(16).putShort((short) 1).putShort((short) 1).putInt(8000).putInt(16000)
                .putShort((short) 2).putShort((short) 16).put("data".getBytes(US_ASCII)).putInt(bytes).array();
    }
}
