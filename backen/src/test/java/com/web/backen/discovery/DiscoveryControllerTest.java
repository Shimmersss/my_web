package com.web.backen.discovery;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthExceptionHandler;
import com.web.backen.auth.AuthService;
import com.web.backen.config.AuthConfig;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

import static com.web.backen.discovery.DiscoverySource.*;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class DiscoveryControllerTest {
    private static final String PATH = "/api/media/discover";
    private final ObjectMapper mapper = new ObjectMapper();
    private JdbcTemplate db;
    private AuthService authentication;
    private Cookie owner;
    private Cookie other;
    private Cookie root;
    private Cookie trial;
    private Stub upstream;
    private DiscoveryService service;
    private MockMvc api;

    /** Deliberately controlled upstream responses. The live five-directory check is separate. */
    static final class Stub extends DiscoveryHttp {
        private final ObjectMapper mapper;
        final AtomicInteger publicCalls = new AtomicInteger();
        final AtomicInteger privateCalls = new AtomicInteger();
        final AtomicInteger episodeCalls = new AtomicInteger();
        final AtomicInteger images = new AtomicInteger();
        volatile IOException episodeFailure;
        boolean allowDesktop = true;
        boolean unavailable;
        boolean invalidImage;
        volatile String bangumiBody;
        volatile String archiveParameters;

        Stub(ObjectMapper mapper) {
            super(mapper, "", "");
            this.mapper = mapper;
        }

        @Override boolean hasDesktop() { return allowDesktop; }

        @Override JsonNode episodes(DiscoveryEpisodes.Request request) throws IOException {
            episodeCalls.incrementAndGet();
            if (episodeFailure != null) throw episodeFailure;
            return request.source() == BANGUMI
                    ? mapper.readTree("""
                            {"offset":0,"limit":100,"total":1,"data":[{"id":6,"type":0,"sort":13,"ep":1,
                              "name_cn":"初见","name":"Chapter","subject_id":1,"airdate":"2024-01-01"}]}
                            """)
                    : mapper.readTree("""
                            [{"id":45,"type":"regular","season":2,"number":1,"name":"Next","airdate":null}]
                            """);
        }

        @Override JsonNode desktop() throws IOException {
            privateCalls.incrementAndGet();
            return mapper.readTree("""
                    {"ok": true, "data": [
                      {"title":"潮汐","year":"1999","url":"https://pan.quark.cn/s/onlyold","expires_at":"2001-01-01T00:00:00Z"},
                      {"title":"潮汐","year":"1999","url":"https://pan.quark.cn/s/current?pwd=removed#more","passcode":"DoNotSend",
                         "path":"folder/hidden","saved_at":"2020-02-01T00:00:00Z","expires_at":"2097-01-01T00:00:00Z"},
                      {"title":"潮汐","year":"1999","url":"https://elsewhere.invalid/s/redirect","expires_at":"2097-01-01T00:00:00Z"},
                      {"title":"潮汐","year":"2020","url":"https://pan.quark.cn/s/second","expires_at":"2097-01-01T00:00:00Z"},
                      {"title":"潮汐 1999 提取码 ABCD","url":"https://pan.quark.cn/s/redact","expires_at":"2097-01-01T00:00:00Z"},
                      {"title":"潮汐 1999 DoNotSend","url":"https://pan.quark.cn/s/sensitive","passcode":"DoNotSend","expires_at":null},
                      {"title":"潮汐 1999 ｐｗｄ＝1234","url":"https://pan.quark.cn/s/fullwidth","expires_at":null},
                      {"title":"潮汐 2023","url":"https://pan.quark.cn/s/permanent","expires_at":null},
                      {"title":"潮汐","year":"1999","url":"https://pan.quark.cn/s/noexpiry"}
                    ]}
                    """);
        }

        @Override JsonNode query(DiscoverySource source, String parameters, String jsonBody) throws IOException {
            publicCalls.incrementAndGet();
            switch (source) {
                case BANGUMI -> {
                    bangumiBody = jsonBody;
                    return mapper.readTree("""
                            {"total":2,"data":[
                              {"id":1,"name_cn":"海风","type":2,"date":"2012-09-10","summary":"&lt;i&gt;夏天&lt;/i&gt;"},
                              {"id":2,"name_cn":"Blocked","type":2,"nsfw":true}]}
                            """);
                }
                case TVMAZE -> {
                    return mapper.readTree("""
                            [{"show":{"id":6,"url":"https://elsewhere.invalid/path","name":"Tide","premiered":"2015-07-10",
                              "summary":"<b>Sea</b> &amp; air","image":{"medium":"https://static.tvmaze.com/uploads/images/medium_portrait/4/21.jpg"}}}]
                            """);
                }
                case COMMONS -> {
                    if (unavailable) throw new IOException("DoNotEcho");
                    return mapper.readTree("""
                            {"query":{"pages":[{"pageid":9,"title":"File:Sea.webm",
                              "imageinfo":[{"thumburl":"https://elsewhere.invalid/picture",
                                "extmetadata":{"LicenseShortName":{"value":"CC0"},"DateTimeOriginal":{"value":"2024"}}}]}]}}
                            """);
                }
                case NASA -> {
                    return mapper.readTree("""
                            {"collection":{"metadata":{"total_hits":20},"items":[
                              {"data":[{"title":"Blue planet","nasa_id":"ID 001","date_created":"2021-05-06"}],
                               "links":[{"rel":"preview","href":"https://images-assets.nasa.gov/video/ID 001/ID 001~thumb.jpg"}]}]}}
                            """);
                }
                case ARCHIVE -> {
                    archiveParameters = parameters;
                    return mapper.readTree("""
                            {"response":{"numFound":2,"docs":[
                              {"identifier":"id_a","title":"Archive","year":1920,"licenseurl":"https://creativecommons.org/licenses/by-sa/4.0/"},
                              {"identifier":"../unexpected","title":"Skipped"}]}}
                            """);
                }
                default -> throw new AssertionError();
            }
        }

        @Override Image image(DiscoverySource source, URI link) throws IOException {
            images.incrementAndGet();
            if (invalidImage) return new Image("image/jpeg", "<html>".getBytes());
            var bytes = new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(16, 12, BufferedImage.TYPE_INT_RGB), "jpeg", bytes);
            return new Image("image/jpeg", bytes.toByteArray());
        }
    }

    @BeforeEach
    void setup() {
        var source = new DriverManagerDataSource("jdbc:h2:mem:discover_" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", "");
        new ResourceDatabasePopulator(new ClassPathResource("schema.sql")).execute(source);
        db = new JdbcTemplate(source);
        db.update("""
                INSERT INTO users(id,username,password_hash,role,credits) VALUES
                (1,'owner','x','USER',10),(2,'viewer','x','USER',10),(3,'publisher','x','ROOT',10),
                (4,'trial','x','MATCHMAKING_TRIAL',0)
                """);
        authentication = new AuthService(db, new AuthConfig());
        owner = session(1);
        other = session(2);
        root = session(3);
        trial = session(4);
        upstream = new Stub(mapper);
        var limits = new DiscoveryLimits();
        var images = new DiscoveryImages(upstream, limits);
        service = new DiscoveryService(upstream, new DiscoveryProviders(upstream, mapper), images, limits, new DiscoveryVideos(upstream, limits, false));
        api = MockMvcBuilders.standaloneSetup(new DiscoveryController(authentication, service, images))
                .setControllerAdvice(new AuthExceptionHandler()).build();
    }

    private Cookie session(long id) {
        return new Cookie(AuthService.COOKIE_NAME, authentication.createSessionForUser(id).token());
    }

    @AfterEach void close() {
        service.stop();
        upstream.stop();
        db.execute("SHUTDOWN");
    }

    private JsonNode search(Cookie who, String source, String q) throws Exception {
        var response = api.perform(get(PATH).cookie(who).param("source", source).param("q", q))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.code").value(200)).andReturn().getResponse();
        return mapper.readTree(response.getContentAsByteArray()).path("data");
    }

    @Test
    void guestsTrialWrongPageAndUnknownSourcesAreRejectedBeforeUpstreamIo() throws Exception {
        api.perform(get(PATH).param("q", "movie")).andExpect(status().isUnauthorized());
        api.perform(get(PATH + "/sources").cookie(trial)).andExpect(status().isForbidden());
        api.perform(get(PATH).cookie(trial).param("q", "movie")).andExpect(status().isForbidden());
        api.perform(get(PATH + "/thumbnail/ignored").cookie(trial)).andExpect(status().isForbidden());
        api.perform(get(PATH).cookie(root).header("X-Media-Owner", "1").param("q", "movie").param("source", "desktop"))
                .andExpect(status().isForbidden());
        api.perform(get(PATH).cookie(owner).header("X-Media-Owner", "2").param("q", "movie"))
                .andExpect(status().isForbidden());
        api.perform(get(PATH).cookie(owner).param("q", "movie").param("source", "desktop")).andExpect(status().isForbidden());
        api.perform(get(PATH).cookie(owner).param("q", "movie").param("source", "https://other.invalid/"))
                .andExpect(status().isBadRequest());
        for (String page : List.of("0", "-1", "11")) {
            api.perform(get(PATH).cookie(owner).param("q", "movie").param("page", page)).andExpect(status().isBadRequest());
        }
        for (String term : List.of("", "  ", "///", "海".repeat(81), "换\n行")) {
            api.perform(get(PATH).cookie(owner).param("q", term)).andExpect(status().isBadRequest());
        }
        assertEquals(0, upstream.publicCalls.get());
        assertEquals(0, upstream.privateCalls.get());
    }

    @Test
    void typedPublicSourcesAreBoundedAttributedAndIndependentOfDesktop() throws Exception {
        var response = search(root, "all", "新海: title*");
        assertEquals(5, response.path("sources").size());
        assertEquals(5, response.path("items").size());
        assertTrue(response.path("hasMore").asBoolean());
        var items = response.path("items");
        assertEquals("夏天", items.get(0).path("description").asText());
        assertEquals("https://www.tvmaze.com/shows/6", items.get(1).path("url").asText());
        assertEquals("CC BY-SA", items.get(1).path("license").asText());
        assertEquals("TVmaze", items.get(1).path("sourceName").asText());
        assertEquals("Sea & air", items.get(1).path("description").asText());
        assertEquals("Sea", items.get(2).path("title").asText());
        assertTrue(items.get(2).path("thumbnail").asText().isEmpty());
        assertEquals("https://images.nasa.gov/details/ID%20001", items.get(3).path("url").asText());
        assertEquals("CC BY-SA 4.0", items.get(4).path("license").asText());
        assertFalse(response.toString().contains("elsewhere.invalid"));
        assertFalse(response.toString().contains("Blocked"));
        assertFalse(response.toString().contains("desktop"));
        assertFalse(response.toString().contains("static.tvmaze.com"));
        assertFalse(upstream.archiveParameters.contains("*"));
        assertTrue(upstream.archiveParameters.contains("sort%5B%5D=downloads%20desc&sort%5B%5D=identifier%20asc"));
        assertFalse(mapper.readTree(upstream.bangumiBody).path("filter").path("nsfw").asBoolean(true));
        search(owner, "all", "新海: title*");
        assertEquals(5, upstream.publicCalls.get());
        assertEquals(0, upstream.privateCalls.get());
        api.perform(get(PATH).cookie(owner).param("q", "moon").param("page", "10"))
                .andExpect(jsonPath("$.data.hasMore").value(false));
    }

    @Test
    void singleSourceFailureDoesNotLeakErrorsOrPoisonTheSuccessCache() throws Exception {
        upstream.unavailable = true;
        var result = search(owner, "all", "wave");
        assertEquals(4, result.path("items").size());
        assertEquals("failed", result.path("sources").get(2).path("state").asText());
        assertFalse(result.toString().contains("DoNotEcho"));
        upstream.unavailable = false;
        assertEquals(5, search(owner, "all", "wave").path("items").size());
        assertEquals(6, upstream.publicCalls.get());
    }

    @Test
    void desktopIsOptInRootOnlyNeverSentToPublicSourcesAndNeverReturnsSecrets() throws Exception {
        api.perform(get(PATH + "/sources").cookie(owner)).andExpect(jsonPath("$.data.desktop").value(false));
        api.perform(get(PATH + "/sources").cookie(root)).andExpect(jsonPath("$.data.desktop").value(true));
        var result = search(root, "desktop", "潮汐 1999");
        assertEquals(1, result.path("items").size());
        assertEquals("https://pan.quark.cn/s/current", result.path("items").get(0).path("url").asText());
        for (String privateField : List.of("passcode", "DoNotSend", "folder/hidden", "removed", "ABCD", "onlyold")) {
            assertFalse(result.toString().contains(privateField));
        }
        var list = search(root, "desktop", "潮汐").path("items");
        assertEquals(3, list.size());
        assertEquals("https://pan.quark.cn/s/permanent", list.path(2).path("url").asText());
        assertEquals(2, upstream.privateCalls.get());
        assertEquals(0, upstream.publicCalls.get());
        upstream.allowDesktop = false;
        assertEquals("disabled", search(root, "desktop", "潮汐").path("sources").get(0).get("state").asText());
        assertEquals(2, upstream.privateCalls.get());
    }

    @Test
    void shortLivedImageHandlesAreScopedAndNeverFetchUrlsFromClients() throws Exception {
        String image = search(owner, "tvmaze", "tide").path("items").get(0).path("thumbnail").asText();
        assertTrue(image.startsWith(PATH + "/thumbnail/"));
        api.perform(get(image)).andExpect(status().isUnauthorized());
        api.perform(get(image).cookie(other)).andExpect(status().isNotFound());
        api.perform(get(image).cookie(root)).andExpect(status().isNotFound());
        api.perform(get(PATH + "/thumbnail/unknown").param("url", "https://elsewhere.invalid/").cookie(owner))
                .andExpect(status().isNotFound());
        assertEquals(0, upstream.images.get());
        upstream.invalidImage = true;
        api.perform(get(image).cookie(owner)).andExpect(status().isNotFound());
        upstream.invalidImage = false;
        for (int i = 0; i < 2; i++) {
            api.perform(get(image).cookie(owner)).andExpect(status().isOk()).andExpect(content().contentType("image/jpeg"))
                    .andExpect(header().string("X-Content-Type-Options", "nosniff"));
        }
        assertEquals(2, upstream.images.get());
        db.update("UPDATE users SET enabled=FALSE WHERE id=1");
        api.perform(get(image).cookie(owner)).andExpect(status().isUnauthorized());
    }

    @Test
    void episodeIndexRejectsUntrustedParametersAndStaleOrTrialSessionsBeforeIo() throws Exception {
        String path = PATH + "/episodes";
        api.perform(get(path).param("id", "1").param("source", "tvmaze")).andExpect(status().isUnauthorized());
        api.perform(get(path).cookie(trial).param("id", "1").param("source", "bangumi")).andExpect(status().isForbidden());
        api.perform(get(path).cookie(owner).header("X-Media-Owner", "2").param("source", "tvmaze").param("id", "1"))
                .andExpect(status().isForbidden());
        for (String source : List.of("desktop", "all", "archive", "https://other.invalid", "TVMAZE", "tvmaze/1")) {
            api.perform(get(path).cookie(root).param("source", source).param("id", "1")).andExpect(status().isBadRequest());
        }
        for (String id : List.of("", "0", "01", "-1", "+1", " 1", "1.5", "１２", "2147483648", "1".repeat(90),
                "1?specials=1", "1/episodes", "../1", "1&limit=200", "tvmaze:1", "1%26offset%3D2")) {
            api.perform(get(path).cookie(owner).param("source", "tvmaze").param("id", id))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(400));
        }
        for (String page : List.of("0", "101", "1.0", "01", "-1", "1&offset=5", "")) {
            api.perform(get(path).cookie(owner).param("source", "bangumi").param("id", "1").param("page", page))
                    .andExpect(status().isBadRequest());
        }
        api.perform(get(path).cookie(owner).param("id", "1")).andExpect(status().isBadRequest());
        api.perform(get(path).cookie(owner).param("source", "tvmaze")).andExpect(status().isBadRequest());
        api.perform(get(path).cookie(owner).param("source", "tvmaze").param("id", "1", "2")).andExpect(status().isBadRequest());
        api.perform(get(path).cookie(owner).param("source", "tvmaze", "bangumi").param("id", "1")).andExpect(status().isBadRequest());
        for (String key : List.of("q", "url", "file", "specials", "limit", "offset")) {
            api.perform(get(path).cookie(owner).param("source", "tvmaze").param("id", "1").param(key, "x"))
                    .andExpect(status().isBadRequest());
        }
        assertEquals(0, upstream.episodeCalls.get() + upstream.privateCalls.get() + upstream.publicCalls.get());
    }

    @Test
    void episodeIndexSharesSearchQuotaAndRechecksIdentityOnCachedResponses() throws Exception {
        String path = PATH + "/episodes";
        api.perform(get(path).cookie(owner).param("source", "bangumi").param("id", "1"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.code").value(200)).andExpect(jsonPath("$.data.id").value("1"))
                .andExpect(jsonPath("$.data.source").value("bangumi")).andExpect(jsonPath("$.data.page").value(1))
                .andExpect(jsonPath("$.data.hasMore").value(false)).andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].season").value(1)).andExpect(jsonPath("$.data.items[0].number").value(1))
                .andExpect(jsonPath("$.data.items[0].title").value("初见"))
                .andExpect(jsonPath("$.data.items[0].airdate").value("2024-01-01"))
                .andExpect(jsonPath("$.data.items[0].url").value("https://bgm.tv/ep/6"));
        for (int i = 0; i < 17; i++) search(owner, "bangumi", "wave");
        api.perform(get(path).cookie(owner).param("source", "bangumi").param("id", "1"))
                .andExpect(status().isTooManyRequests());
        api.perform(get(path).cookie(other).param("source", "bangumi").param("id", "1"))
                .andExpect(status().isOk());
        db.update("UPDATE users SET enabled=FALSE WHERE id=2");
        api.perform(get(path).cookie(other).param("source", "bangumi").param("id", "1"))
                .andExpect(status().isUnauthorized());
        assertEquals(1, upstream.episodeCalls.get());
        assertEquals(1, upstream.publicCalls.get());
        assertEquals(0, upstream.privateCalls.get());
    }

    @Test
    void episodeFailuresAreRedactedAndNeverCachedOrRetriedInBackground() throws Exception {
        String path = PATH + "/episodes";
        upstream.episodeFailure = new IOException("DoNotEcho");
        api.perform(get(path).cookie(owner).param("source", "tvmaze").param("id", "1"))
                .andExpect(status().isBadGateway()).andExpect(content().string(not(containsString("DoNotEcho"))));
        assertEquals(1, upstream.episodeCalls.get());
        upstream.episodeFailure = new java.net.http.HttpTimeoutException("DoNotEcho");
        api.perform(get(path).cookie(owner).param("source", "tvmaze").param("id", "1"))
                .andExpect(status().isGatewayTimeout()).andExpect(content().string(not(containsString("DoNotEcho"))));
        assertEquals(2, upstream.episodeCalls.get());
        upstream.episodeFailure = null;
        api.perform(get(path).cookie(root).param("source", "tvmaze").param("id", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.items[0].airdate").value(""))
                .andExpect(jsonPath("$.data.items[0].season").value(2));
        assertEquals(3, upstream.episodeCalls.get());
    }

    @Test
    void rateLimitsApplyEvenToHitsAndStayPerViewer() throws Exception {
        for (int i = 0; i < 18; i++) search(owner, "tvmaze", "wave");
        api.perform(get(PATH).cookie(owner).param("q", "wave").param("source", "tvmaze"))
                .andExpect(status().isTooManyRequests()).andExpect(content().string(not(containsString("stack"))));
        search(other, "tvmaze", "wave");
        assertEquals(1, upstream.publicCalls.get());
        var gate = new DiscoveryLimits();
        for (int i = 0; i < 120; i++) gate.image(21);
        assertEquals(429, assertThrows(AuthException.class, () -> gate.image(21)).getStatus());
        for (int i = 0; i < 18; i++) assertTrue(gate.upstream(NASA));
        assertFalse(gate.upstream(NASA));
    }
}
