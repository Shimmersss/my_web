package com.web.backen.discovery;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.web.backen.auth.AuthException;
import com.web.backen.discovery.DiscoveryEpisodes.Episode;
import com.web.backen.discovery.DiscoveryEpisodes.Request;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import static com.web.backen.discovery.DiscoverySource.*;
import static org.junit.jupiter.api.Assertions.*;

class DiscoveryEpisodesTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final DiscoveryLimits limits = new DiscoveryLimits();
    private final List<Request> calls = new ArrayList<>();
    private JsonNode response;
    private final DiscoveryHttp http = new DiscoveryHttp(mapper, "", "") {
        @Override JsonNode episodes(Request request) {
            calls.add(request);
            return response;
        }
    };
    private final DiscoveryEpisodes directory = new DiscoveryEpisodes(http, limits);

    @AfterEach void close() { http.stop(); }

    @Test
    void onlyNumericIdsAndTwoFixedHttpsEndpointsArePossible() {
        assertEquals("https://api.bgm.tv/v0/episodes?subject_id=975&type=0&limit=100&offset=100",
                new Request(BANGUMI, 975, 2).endpoint().toASCIIString());
        assertEquals("https://api.bgm.tv/v0/episodes?subject_id=975&type=0&limit=100&offset=9900",
                new Request(BANGUMI, 975, 100).endpoint().toASCIIString());
        assertEquals("https://api.tvmaze.com/shows/526/episodes", new Request(TVMAZE, 526, 3).endpoint().toASCIIString());
        for (DiscoverySource other : List.of(ARCHIVE, COMMONS, NASA, DESKTOP)) {
            assertThrows(AuthException.class, () -> new Request(other, 1, 1));
        }
        assertThrows(AuthException.class, () -> new Request(TVMAZE, 0, 1));
        assertThrows(AuthException.class, () -> new Request(BANGUMI, 1, 101));
    }

    @Test
    void bangumiUsesLocalEpisodeNumbersAndCanonicalChineseCreditsWithoutRounding() throws Exception {
        response = mapper.readTree("""
                {"total":13,"limit":100,"offset":0,"data":[
                 {"id":1,"subject_id":5,"type":0,"sort":13,"ep":1.0,"name":"Original","name_cn":"&lt;i&gt;潮汐&lt;/i&gt;",
                  "airdate":"2024-02-29","url":"https://other.invalid"},
                 {"id":2,"type":1,"sort":2,"name_cn":"SP"},
                 {"id":3,"type":0,"sort":13.5,"ep":2},
                 {"id":4,"type":0,"sort":14,"ep":1.5},
                 {"id":5,"type":0,"sort":14.0,"ep":2,"name_cn":" ","name":"Night &amp; Day","airdate":"2023-02-29"},
                 {"id":6,"type":0,"sort":3,"name_cn":"月光","airdate":"2022-05-01"},
                 {"id":7,"type":0,"sort":4,"locked":true},
                 {"id":8,"type":0,"sort":5,"nsfw":true},
                 {"id":9,"type":0,"sort":0,"ep":1},
                 {"id":10,"type":0,"sort":5,"ep":0},
                 {"id":11,"type":0,"sort":7,"ep":2},
                 {"id":1,"type":0,"sort":8,"ep":4},
                 {"id":13,"type":0,"sort":8,"ep":4,"name_cn":null,"airdate":"0000-00-00"}
                ]}
                """);
        var page = directory.load(new Request(BANGUMI, 5, 1));
        assertFalse(page.hasMore());
        assertEquals(List.of(
                new Episode(1, 1, "潮汐", "2024-02-29", "https://bgm.tv/ep/1"),
                new Episode(1, 2, "Night & Day", "", "https://bgm.tv/ep/5"),
                new Episode(1, 3, "月光", "2022-05-01", "https://bgm.tv/ep/6"),
                new Episode(1, 4, "", "", "https://bgm.tv/ep/13")
        ), page.items());
        assertThrows(UnsupportedOperationException.class, page.items()::clear);
    }

    @Test
    void bangumiPaginatesByUpstreamOffsetsEvenWhenFilteredRowsCreateGaps() throws Exception {
        ArrayNode first = mapper.createArrayNode();
        for (int i = 1; i <= 100; i++) first.addObject().put("id", i).put("sort", i).put("type", i == 47 ? 1 : 0);
        response = mapper.createObjectNode().put("total", 101).put("offset", 0).set("data", first);
        var request = new Request(BANGUMI, 975, 1);
        var page = directory.load(request);
        assertTrue(page.hasMore());
        assertEquals(99, page.items().size());
        response = mapper.readTree("""
                {"total":101,"offset":100,"data":[{"id":101,"type":0,"sort":101}]}
                """);
        var last = directory.load(new Request(BANGUMI, 975, 2));
        assertEquals(101, last.items().get(0).number());
        assertFalse(last.hasMore());
        assertEquals(page, directory.load(request));
        assertEquals(List.of(request, new Request(BANGUMI, 975, 2)), calls);
    }

    @Test
    void tvmazePagesShareOneFilteredSnapshotWithoutSpecialsDuplicatePositionsOrUntrustedLinks() throws Exception {
        ArrayNode all = (ArrayNode) mapper.readTree("""
                [
                 {"id":1,"season":1,"number":1,"type":"regular","name":"<b>Pilot</b>",
                  "airdate":"2022-02-15","url":"https://www.tvmaze.com/episodes/1/pilot-1x01"},
                 {"id":2,"season":1,"number":2,"type":"significant_special"},
                 {"id":3,"season":1,"number":2,"type":"regular","name":"Test","url":"https://www.tvmaze.com/episodes/1/not-this"},
                 {"id":4,"season":1,"number":2,"type":"regular"},
                 {"id":1,"season":1,"number":3,"type":"regular"},
                 {"id":6,"season":1,"number":1.5,"type":"regular"},
                 {"id":7,"season":0,"number":1,"type":"regular"},
                 {"id":8,"season":1,"number":null,"type":"regular"},
                 {"id":9,"season":1,"number":3,"type":"regular","url":"https://www.tvmaze.com/episodes/9/a?token=hidden"},
                 {"id":10,"season":1,"number":4,"type":"regular","url":"https://example.invalid/episodes/10"}
                ]
                """);
        String longName = "星".repeat(88) + "🌟尾声";
        for (int n = 1; n <= 198; n++) {
            all.addObject().put("id", 100 + n).put("season", 2).put("number", n)
                    .put("type", "regular").put("name", n == 1 ? longName : "");
        }
        response = all;
        var second = directory.load(new Request(TVMAZE, 526, 2));
        assertEquals(100, second.items().size());
        assertEquals(97, second.items().get(0).number());
        assertTrue(second.hasMore());
        // Later pages use the first normalized snapshot, even if the upstream changes during pagination.
        response = mapper.createArrayNode();
        var first = directory.load(new Request(TVMAZE, 526, 1));
        assertEquals(100, first.items().size());
        assertTrue(first.hasMore());
        assertEquals(new Episode(1, 1, "Pilot", "2022-02-15", "https://www.tvmaze.com/episodes/1/pilot-1x01"),
                first.items().get(0));
        assertEquals("https://www.tvmaze.com/episodes/3", first.items().get(1).url());
        assertEquals("https://www.tvmaze.com/episodes/9", first.items().get(2).url());
        assertEquals("https://www.tvmaze.com/episodes/10", first.items().get(3).url());
        assertEquals("星".repeat(88) + "…", first.items().get(4).title());
        var last = directory.load(new Request(TVMAZE, 526, 3));
        assertEquals(2, last.items().size());
        assertEquals(198, last.items().get(1).number());
        assertFalse(last.hasMore());
        assertTrue(directory.load(new Request(TVMAZE, 526, 4)).items().isEmpty());
        assertEquals(List.of(new Request(TVMAZE, 526, 1)), calls);
        assertTrue(directory.load(new Request(TVMAZE, 1, 1)).items().isEmpty());
        assertEquals(2, calls.size());
    }

    @Test
    void invalidUpstreamEnvelopesNeverPoisonTheCache() throws Exception {
        var query = new Request(BANGUMI, 975, 1);
        for (String malformed : List.of("null", "{}", "[]", "{\"total\":1,\"data\":[]}",
                "{\"total\":0,\"offset\":100,\"data\":[]}",
                "{\"total\":-1,\"data\":[]}", "{\"total\":0,\"data\":[{}]}",
                "{\"total\":1,\"data\":[{\"id\":22,\"subject_id\":44,\"type\":0,\"sort\":1}]}")) {
            response = mapper.readTree(malformed);
            assertThrows(IOException.class, () -> directory.load(query));
        }
        ArrayNode tooMany = mapper.createArrayNode();
        for (int i = 1; i <= 101; i++) tooMany.addObject().put("id", i).put("type", 0).put("sort", i);
        response = mapper.createObjectNode().put("total", 101).set("data", tooMany);
        assertThrows(IOException.class, () -> directory.load(query));
        response = mapper.readTree("{\"total\":0,\"data\":[]}");
        assertTrue(directory.load(query).items().isEmpty());
        assertThrows(IOException.class, () -> directory.load(new Request(TVMAZE, 975, 1)));
        response = mapper.readTree("[{\"error\":\"invalid\"}]");
        assertThrows(IOException.class, () -> directory.load(new Request(TVMAZE, 975, 1)));
    }

    @Test
    void episodeLookupRespectsTheExistingPerDirectoryNetworkWindow() throws Exception {
        for (int n = 0; n < 18; n++) assertTrue(limits.upstream(TVMAZE));
        assertEquals(429, assertThrows(AuthException.class, () -> directory.load(new Request(TVMAZE, 1, 1))).getStatus());
        assertTrue(calls.isEmpty());
        response = mapper.readTree("{\"total\":0,\"data\":[]}");
        assertFalse(directory.load(new Request(BANGUMI, 1, 1)).hasMore());
        assertEquals(1, calls.size());
    }
}
