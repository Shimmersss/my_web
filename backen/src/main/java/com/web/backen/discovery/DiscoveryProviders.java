package com.web.backen.discovery;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.text.Normalizer;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.web.backen.discovery.DiscoverySource.*;
import static java.nio.charset.StandardCharsets.UTF_8;

/** Public adapters return plain-text catalog entries and source pages, never media file URLs. */
@Component
class DiscoveryProviders {
    static final int LIMIT = 6;
    private static final Pattern YEAR = Pattern.compile("(?<![0-9])((?:18|19|20|21)[0-9]{2})(?![0-9])");
    private static final Pattern CC = Pattern.compile(
            "^https?://creativecommons\\.org/(licenses|publicdomain)/([a-z-]+)/([0-9.]+)(?:/.*)?$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern MARKUP = Pattern.compile("<[^>]{0,2048}>");
    private static final Pattern UNSAFE_LABEL = Pattern.compile(
            "(?i)(?:https?://|www\\.|[/\\\\]|提取码|口令|密码|passcode|password|(?:pwd|token)\\s*[:=])");
    private static final Pattern SITE_LINK = Pattern.compile("https://www\\.tvmaze\\.com/shows/([0-9]+)(?:/[a-zA-Z0-9_-]+)?");
    private static final Pattern DESKTOP_LINK = Pattern.compile("https://pan\\.quark\\.cn/s/([a-zA-Z0-9_-]{3,128})/?");
    private final DiscoveryHttp http;
    private final ObjectMapper mapper;

    record Entry(String id, DiscoverySource source, String title, String description, String url,
                 String year, String license, String kind, URI thumbnail, boolean compatible) {
        Entry(String id, DiscoverySource source, String title, String description, String url,
              String year, String license, String kind, URI thumbnail) {
            this(id, source, title, description, url, year, license, kind, thumbnail, true);
        }
    }
    record Page(List<Entry> items, boolean more) {}

    DiscoveryProviders(DiscoveryHttp http, ObjectMapper mapper) {
        this.http = http;
        this.mapper = mapper;
    }

    Page fetch(DiscoverySource source, String query, int page) throws IOException {
        int offset = (page - 1) * LIMIT;
        return switch (source) {
            case BANGUMI -> bangumi(query, offset);
            case TVMAZE -> tvmaze(query, offset);
            case COMMONS -> commons(literal(query), offset);
            case NASA -> nasa(query, page);
            case ARCHIVE -> archive(literal(query), page, false);
            case DESKTOP -> local(query, offset);
        };
    }

    private Page bangumi(String query, int offset) throws IOException {
        String body = mapper.writeValueAsString(Map.of("keyword", query, "sort", "match",
                "filter", Map.of("type", List.of(2, 6), "nsfw", false)));
        JsonNode result = http.query(BANGUMI, "limit=" + LIMIT + "&offset=" + offset, body);
        JsonNode list = array(result.path("data"));
        List<Entry> entries = new ArrayList<>();
        for (JsonNode item : list) {
            if (item.path("nsfw").asBoolean() || item.path("locked").asBoolean()) continue;
            long id = item.path("id").asLong();
            int type = item.path("type").asInt();
            String name = plain(item.path("name_cn"), 180);
            if (name.isEmpty()) name = plain(item.path("name"), 180);
            if (id <= 0 || name.isEmpty() || (type != 2 && type != 6)) continue;
            JsonNode images = item.path("images");
            URI pic = BANGUMI.thumbnail(images.path("common").asText(""));
            if (pic == null) pic = BANGUMI.thumbnail(images.path("medium").asText(""));
            entries.add(new Entry("bangumi:" + id, BANGUMI, name, plain(item.path("summary"), 320),
                    "https://bgm.tv/subject/" + id, year(item.path("date")), "", type == 2 ? "动画" : "影视", pic));
            if (entries.size() == LIMIT) break;
        }
        return new Page(entries, result.path("total").asLong() > offset + LIMIT);
    }

    private Page tvmaze(String query, int offset) throws IOException {
        if (offset >= 12) return new Page(List.of(), false);
        JsonNode list = array(http.query(TVMAZE, "q=" + enc(query), null));
        List<Entry> entries = new ArrayList<>();
        for (int i = offset; i < list.size() && i < offset + LIMIT; i++) {
            JsonNode show = list.path(i).path("show");
            long id = show.path("id").asLong();
            String title = plain(show.path("name"), 180);
            if (id <= 0 || title.isEmpty()) continue;
            String link = show.path("url").asText("");
            Matcher original = SITE_LINK.matcher(link);
            if (!original.matches() || !original.group(1).equals(Long.toString(id))) {
                link = "https://www.tvmaze.com/shows/" + id;
            }
            entries.add(new Entry("tvmaze:" + id, TVMAZE, title, plain(show.path("summary"), 320), link,
                    year(show.path("premiered")), "CC BY-SA", "剧集",
                    TVMAZE.thumbnail(show.path("image").path("medium").asText(""))));
        }
        return new Page(entries, list.size() > offset + LIMIT);
    }

    private Page commons(String query, int offset) throws IOException {
        String parameters = "action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrsearch="
                + enc(query + " filetype:video") + "&gsrlimit=" + LIMIT + "&gsroffset=" + offset
                + "&prop=imageinfo&iiprop=url%7Cmime%7Cextmetadata&iiextmetadatafilter=LicenseShortName%7CDateTimeOriginal%7CImageDescription&iiurlwidth=360";
        JsonNode result = http.query(COMMONS, parameters, null);
        if (result.has("error")) throw new IOException();
        if (!result.has("query") && result.has("batchcomplete")) return new Page(List.of(), false);
        JsonNode list = array(result.path("query").path("pages"));
        List<Entry> entries = new ArrayList<>();
        for (JsonNode page : list) {
            long pageId = page.path("pageid").asLong();
            String title = plain(page.path("title"), 200).replaceFirst("(?i)^File:", "")
                    .replaceFirst("(?i)\\.(?:webm|ogv|mp4|ogg|mov)$", "").strip();
            JsonNode info = page.path("imageinfo").path(0);
            if (pageId <= 0 || title.isEmpty() || !info.isObject()) continue;
            JsonNode fields = info.path("extmetadata");
            entries.add(new Entry("commons:" + pageId, COMMONS, title,
                    plain(fields.path("ImageDescription").path("value"), 320),
                    "https://commons.wikimedia.org/?curid=" + pageId, year(fields.path("DateTimeOriginal").path("value")),
                    plain(fields.path("LicenseShortName").path("value"), 70), "视频",
                    COMMONS.thumbnail(info.path("thumburl").asText("")), "video/webm".equals(info.path("mime").asText())));
            if (entries.size() == LIMIT) break;
        }
        return new Page(entries, result.has("continue"));
    }

    private Page nasa(String query, int page) throws IOException {
        JsonNode collection = http.query(NASA, "q=" + enc(query) + "&media_type=video&page_size=" + LIMIT
                + "&page=" + page, null).path("collection");
        List<Entry> entries = new ArrayList<>();
        for (JsonNode item : array(collection.path("items"))) {
            JsonNode data = item.path("data").path(0);
            String id = data.path("nasa_id").asText("");
            String title = plain(data.path("title"), 180);
            if (title.isEmpty() || id.isBlank() || id.length() > 180 || id.contains("..")
                    || id.contains("/") || id.contains("\\") || id.codePoints().anyMatch(Character::isISOControl)) continue;
            URI pic = null;
            for (JsonNode link : item.path("links")) {
                URI candidate = NASA.thumbnail(link.path("href").asText(""));
                if (candidate == null) continue;
                pic = candidate;
                if ("preview".equals(link.path("rel").asText())) break;
            }
            entries.add(new Entry("nasa:" + id, NASA, title, plain(data.path("description"), 320),
                    "https://images.nasa.gov/details/" + enc(id), year(data.path("date_created")), "", "影像", pic));
            if (entries.size() == LIMIT) break;
        }
        return new Page(entries, collection.path("metadata").path("total_hits").asLong() > (long) page * LIMIT);
    }

    Page licensedArchive(String query, int page) throws IOException {
        return archive(literal(query), page, true);
    }

    private Page archive(String query, int page, boolean licensedOnly) throws IOException {
        String filter = "mediatype:movies AND (title:\"" + query + "\" OR subject:\"" + query + "\")";
        if (licensedOnly) filter += " AND licenseurl:*";
        // Explicit tie-breaking avoids adjacent pages repeating entries on different archive nodes.
        String parameters = "q=" + enc(filter) + "&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=description"
                + "&sort%5B%5D=downloads%20desc&sort%5B%5D=identifier%20asc"
                + "&fl%5B%5D=year&fl%5B%5D=licenseurl&output=json&rows=" + LIMIT + "&page=" + page;
        JsonNode response = http.query(ARCHIVE, parameters, null).path("response");
        List<Entry> entries = new ArrayList<>();
        for (JsonNode item : array(response.path("docs"))) {
            String id = item.path("identifier").asText("");
            String title = plain(item.path("title"), 180);
            if (title.isEmpty() || !id.matches("[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,179}") || id.contains("..")) continue;
            String license = "";
            Matcher cc = CC.matcher(plain(item.path("licenseurl"), 240));
            if (cc.matches()) {
                String type = cc.group(2).toUpperCase(Locale.ROOT);
                if (type.equals("ZERO")) license = "CC0";
                else if (type.equals("MARK")) license = "Public Domain Mark";
                else if (cc.group(1).equalsIgnoreCase("licenses")) license = "CC " + type + " " + cc.group(3);
            }
            entries.add(new Entry("archive:" + id, ARCHIVE, title, plain(item.path("description"), 320),
                    "https://archive.org/details/" + id, year(item.path("year")), license, "馆藏",
                    ARCHIVE.thumbnail("https://archive.org/services/img/" + id)));
            if (entries.size() == LIMIT) break;
        }
        return new Page(entries, response.path("numFound").asLong() > (long) page * LIMIT);
    }

    private Page local(String query, int offset) throws IOException {
        // Only the fixed resource list is requested. A desktop query never leaves this JVM.
        JsonNode result = http.desktop();
        if (!result.isArray() && !result.path("ok").asBoolean()) throw new IOException();
        JsonNode list = array(result.isArray() ? result : result.path("data"));
        String search = literal(query).toLowerCase(Locale.ROOT);
        String[] words = search.split(" +");
        List<Entry> entries = new ArrayList<>();
        Instant now = Instant.now();
        int skipped = 0;
        for (JsonNode item : list) {
            String title = plain(item.path("title"), 180);
            String normalizedTitle = Normalizer.normalize(title, Normalizer.Form.NFKC);
            String code = item.path("passcode").asText("").strip();
            if (title.isBlank() || UNSAFE_LABEL.matcher(normalizedTitle).find()
                    || (!code.isBlank() && normalizedTitle.toLowerCase(Locale.ROOT).contains(code.toLowerCase(Locale.ROOT)))) {
                continue;
            }
            String year = year(item.path("year"));
            if (year.isEmpty()) year = year(item.path("title"));
            String normalized = literal(normalizedTitle).toLowerCase(Locale.ROOT);
            String target = normalized + " " + year;
            if (!Arrays.stream(words).allMatch(target::contains)) continue;
            // The desktop contract uses explicit null for permanent entries. Missing or malformed
            // expiry is not a permanent share.
            JsonNode expiry = item.path("expires_at");
            if (!expiry.isNull()) {
                try {
                    if (!Instant.parse(expiry.asText("")).isAfter(now)) continue;
                } catch (DateTimeParseException invalidExpiry) {
                    continue;
                }
            }
            String link = item.path("url").asText("").split("[?#]", 2)[0];
            Matcher safe = DESKTOP_LINK.matcher(link);
            if (!safe.matches()) continue;
            if (skipped++ < offset) continue;
            if (entries.size() == LIMIT) return new Page(entries, true);
            entries.add(new Entry("desktop:" + safe.group(1), DESKTOP, title, "", link, year, "", "本机资源", null));
        }
        return new Page(entries, false);
    }

    private static JsonNode array(JsonNode value) throws IOException {
        if (!value.isArray()) throw new IOException();
        return value;
    }

    private static String literal(String text) {
        return text.replaceAll("[^\\p{L}\\p{M}\\p{N}]+", " ").strip();
    }

    static String enc(String value) {
        return URLEncoder.encode(value, UTF_8).replace("+", "%20");
    }

    private static String year(JsonNode node) {
        Matcher m = YEAR.matcher(plain(node, 200));
        return m.find() ? m.group(1) : "";
    }

    static String plain(JsonNode node, int limit) {
        String text = (node.isArray() ? node.path(0) : node).asText("");
        if (text.length() > 4096) text = text.substring(0, 4096);
        text = MARKUP.matcher(HtmlUtils.htmlUnescape(text)).replaceAll(" ")
                .replaceAll("[<>\\p{Cc}\\p{Cf}\\s]+", " ").strip();
        if (text.length() <= limit) return text;
        int cut = Character.isHighSurrogate(text.charAt(limit - 2)) ? limit - 2 : limit - 1;
        return text.substring(0, cut).stripTrailing() + "…";
    }
}
