package com.web.backen.discovery;

import com.fasterxml.jackson.databind.JsonNode;
import com.web.backen.auth.AuthException;
import org.springframework.util.MultiValueMap;

import java.io.IOException;
import java.net.URI;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Pattern;

import static com.web.backen.discovery.DiscoverySource.BANGUMI;
import static com.web.backen.discovery.DiscoverySource.TVMAZE;

/** On-demand public episode credits. No caller-supplied URL, filename or search term is forwarded. */
final class DiscoveryEpisodes {
    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 100;
    private static final int MAX_ROWS = PAGE_SIZE * MAX_PAGES;
    private static final Set<String> PARAMETERS = Set.of("source", "id", "page");
    private static final Pattern TV_LINK = Pattern.compile(
            "https://www\\.tvmaze\\.com/episodes/([1-9][0-9]{0,9})(?:/[A-Za-z0-9_-]{1,180})?");

    record Request(DiscoverySource source, int id, int page) {
        Request {
            if (source != BANGUMI && source != TVMAZE) throw new AuthException(400, "请选择 Bangumi 或 TVmaze");
            if (id < 1) throw new AuthException(400, "节目编号无效");
            if (page < 1 || page > MAX_PAGES) throw new AuthException(400, "分集页码范围为 1 至 100");
        }

        static Request parse(MultiValueMap<String, String> parameters) {
            if (!PARAMETERS.containsAll(parameters.keySet())
                    || parameters.values().stream().anyMatch(v -> v.size() != 1)) {
                throw new AuthException(400, "分集请求参数无效");
            }
            return new Request(DiscoverySource.known(parameters.getFirst("source")).orElse(null),
                    positive(parameters.getFirst("id")), parameters.containsKey("page") ? positive(parameters.getFirst("page")) : 1);
        }

        private static int positive(String value) {
            if (value == null || !value.matches("[1-9][0-9]{0,9}")) return 0;
            long numeric = Long.parseLong(value);
            return numeric <= Integer.MAX_VALUE ? (int) numeric : 0;
        }

        int offset() { return (page - 1) * PAGE_SIZE; }

        URI endpoint() {
            return source == BANGUMI
                    ? URI.create("https://api.bgm.tv/v0/episodes?subject_id=" + id + "&type=0&limit=" + PAGE_SIZE + "&offset=" + offset())
                    : URI.create("https://api.tvmaze.com/shows/" + id + "/episodes");
        }
    }

    record Episode(int season, int number, String title, String airdate, String url) {}
    record Page(String source, String id, int page, boolean hasMore, List<Episode> items) {}
    private record Snapshot(List<Episode> items, int total, long until) {}
    private record Position(int season, int number) {}

    private final DiscoveryHttp http;
    private final DiscoveryLimits limits;
    private final Map<Request, Snapshot> recent = new LinkedHashMap<>(16, .75f, true);

    DiscoveryEpisodes(DiscoveryHttp http, DiscoveryLimits limits) {
        this.http = http;
        this.limits = limits;
    }

    Page load(Request request) throws IOException {
        // TVmaze returns all seasons in air order. Page against one bounded snapshot of that order.
        Request key = request.source() == TVMAZE ? new Request(TVMAZE, request.id(), 1) : request;
        Snapshot result = hit(key);
        if (result == null) {
            if (!limits.upstream(key.source())) throw new AuthException(429, "该来源查询较多，请稍后重试");
            result = normalize(key, http.episodes(key));
            remember(key, result);
        }
        List<Episode> items = result.items();
        if (request.source() == TVMAZE) {
            int start = Math.min(request.offset(), items.size());
            items = items.subList(start, Math.min(start + PAGE_SIZE, items.size()));
        }
        return new Page(request.source().key, Integer.toString(request.id()), request.page(),
                request.page() < MAX_PAGES && request.offset() + PAGE_SIZE < result.total(), items);
    }

    private synchronized Snapshot hit(Request key) {
        long now = System.currentTimeMillis();
        recent.values().removeIf(entry -> entry.until() <= now);
        return recent.get(key);
    }

    private synchronized void remember(Request key, Snapshot result) {
        recent.put(key, result);
        int rows = recent.values().stream().mapToInt(entry -> entry.items().size()).sum();
        while (recent.size() > 32 || rows > MAX_ROWS) {
            rows -= recent.remove(recent.keySet().iterator().next()).items().size();
        }
    }

    private static Snapshot normalize(Request request, JsonNode body) throws IOException {
        boolean bangumi = request.source() == BANGUMI;
        if (body == null) throw new IOException();
        JsonNode rows = bangumi ? body.path("data") : body;
        if (!rows.isArray() || rows.size() > (bangumi ? PAGE_SIZE : MAX_ROWS)) throw new IOException();
        int total = 0;
        if (bangumi) {
            total = integer(body.path("total"));
            if (total < 0 || body.has("error")
                    || body.has("offset") && integer(body.path("offset")) != request.offset()
                    || body.has("limit") && integer(body.path("limit")) != PAGE_SIZE
                    || rows.size() > Math.max(0, total - request.offset())
                    || rows.isEmpty() && total > request.offset()) throw new IOException();
        }
        List<Episode> items = new ArrayList<>();
        Set<Integer> seen = new HashSet<>();
        Set<Position> positions = new HashSet<>();
        boolean recognized = rows.isEmpty();
        for (JsonNode row : rows) {
            int id = integer(row.path("id"));
            if (id <= 0 || !row.hasNonNull("type")) continue;
            recognized = true;
            if (row.path("nsfw").asBoolean() || row.path("locked").asBoolean()) continue;
            int season;
            int number;
            String name;
            String link;
            if (bangumi) {
                if (integer(row.path("type")) != 0) continue;
                if (row.has("subject_id") && integer(row.path("subject_id")) != request.id()) throw new IOException();
                // "sort" can continue from a previous season. "ep" is local to this subject.
                // Never round a half episode or renumber a recap as the next full instalment.
                int sort = exactNumber(row.path("sort"));
                if (sort <= 0) continue;
                season = 1;
                number = row.hasNonNull("ep") ? exactNumber(row.path("ep")) : sort;
                name = title(row.path("name_cn"));
                if (name.isEmpty()) name = title(row.path("name"));
                link = "https://bgm.tv/ep/" + id;
            } else {
                if (!"regular".equals(row.path("type").asText())) continue;
                season = integer(row.path("season"));
                number = integer(row.path("number"));
                name = title(row.path("name"));
                String supplied = row.path("url").asText("");
                var match = TV_LINK.matcher(supplied);
                link = match.matches() && match.group(1).equals(Integer.toString(id))
                        ? supplied : "https://www.tvmaze.com/episodes/" + id;
            }
            if (season < 1 || season > 9999 || number < 1 || number > 99999
                    || seen.contains(id) || !positions.add(new Position(season, number))) continue;
            seen.add(id);
            items.add(new Episode(season, number, name, airdate(row.path("airdate")), link));
        }
        if (!recognized) throw new IOException();
        return new Snapshot(List.copyOf(items), bangumi ? total : items.size(),
                System.currentTimeMillis() + DiscoveryService.CACHE_MILLIS);
    }

    private static int integer(JsonNode value) {
        return value.isIntegralNumber() && value.canConvertToInt() ? value.intValue() : -1;
    }

    private static int exactNumber(JsonNode value) {
        return value.isNumber() && value.canConvertToExactIntegral() && value.canConvertToInt() ? value.intValue() : -1;
    }

    private static String title(JsonNode value) {
        return value.isTextual() ? DiscoveryProviders.plain(value, 90) : "";
    }

    private static String airdate(JsonNode value) {
        String text = value.asText("");
        if (text.length() != 10) return "";
        try {
            return LocalDate.parse(text).getYear() > 0 ? text : "";
        } catch (DateTimeParseException invalid) {
            return "";
        }
    }
}
