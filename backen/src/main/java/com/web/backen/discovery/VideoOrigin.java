package com.web.backen.discovery;

import com.fasterxml.jackson.databind.JsonNode;
import com.web.backen.auth.AuthException;

import java.io.IOException;
import java.net.URI;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static com.web.backen.discovery.DiscoveryProviders.enc;
import static com.web.backen.discovery.DiscoveryProviders.plain;
import static com.web.backen.discovery.DiscoverySource.*;

/** Internal only. Endpoints are constructed from catalog identifiers, never from an incoming URL. */
record VideoOrigin(URI file, String mime, String quality, String credit, String license, String page,
                   String name, String title, long size, double duration) {
    private static final Pattern CC = Pattern.compile(
            "https?://creativecommons\\.org/(licenses/(by(?:-sa)?)|publicdomain/(zero|mark))/([1-4]\\.0|2\\.5)(?:/[a-z]{2})?/?",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern EXCLUDED = Pattern.compile(
            "(?iu)copyright|©|all rights reserved|third[- ]party|courtesy of|music\\s*[:\\-]|music (by|from)|licensed (by|to|from)");
    private static final String COMMONS_HOST = "upload.wikimedia.org";

    private static boolean valid(String sourceId) {
        if (sourceId == null || sourceId.contains("..")) return false;
        return sourceId.matches("nasa:[a-zA-Z0-9_-][a-zA-Z0-9_. -]{0,179}")
                || sourceId.matches("archive:[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,179}")
                || sourceId.matches("commons:[1-9][0-9]{0,15}");
    }

    static boolean candidate(DiscoveryProviders.Entry entry) {
        if (!entry.compatible() || !valid(entry.id()) || !entry.id().startsWith(entry.source().key + ":")) return false;
        if (entry.source() == NASA) return !EXCLUDED.matcher(entry.description()).find();
        return entry.license().matches("(?i)CC0(?: 1\\.0)?|Public Domain(?: Mark)?|CC BY(?:-SA)? (?:[1-4]\\.0|2\\.5)(?: [a-z]{2})?");
    }

    static VideoOrigin resolve(DiscoveryHttp http, String sourceId, boolean compact) throws IOException {
        if (!valid(sourceId)) throw unavailable();
        int split = sourceId.indexOf(':');
        String id = sourceId.substring(split + 1);
        return switch (sourceId.substring(0, split)) {
            case "commons" -> commons(http, id);
            case "archive" -> archive(http, id, compact);
            case "nasa" -> nasa(http, id, compact);
            default -> throw unavailable();
        };
    }

    static AuthException unavailable() {
        return new AuthException(422, "未找到许可明确、支持跳转的兼容视频，可前往来源页查看");
    }

    private static VideoOrigin nasa(DiscoveryHttp http, String id, boolean compact) throws IOException {
        String key = enc(id);
        JsonNode data = http.query(NASA, "nasa_id=" + key + "&media_type=video&page_size=1", null)
                .path("collection").path("items").path(0).path("data").path(0);
        String title = plain(data.path("title"), 180);
        String center = plain(data.path("center"), 24);
        String author = plain(data.path("secondary_creator"), 120);
        if (!id.equals(data.path("nasa_id").asText()) || !"video".equals(data.path("media_type").asText())
                || title.isBlank() || !center.matches("[A-Z0-9-]{2,24}")
                || EXCLUDED.matcher(data.path("description").asText("") + " " + author).find()) throw unavailable();
        JsonNode items = http.videoMetadata(URI.create("https://images-api.nasa.gov/asset/" + key))
                .path("collection").path("items");
        String base = "images-assets.nasa.gov/video/" + key + "/" + key + "~";
        // Some NASA asset manifests still use http. Only the exact representation name is taken.
        for (String level : compact ? new String[]{"small", "mobile", "medium"} : new String[]{"medium", "small", "mobile"}) {
            String expected = base + level + ".mp4";
            for (JsonNode item : items) {
                String href = item.path("href").asText("").replace(" ", "%20");
                if (!href.equals("http://" + expected) && !href.equals("https://" + expected)) continue;
                return new VideoOrigin(URI.create("https://" + expected), "video/mp4",
                        level.equals("medium") ? "标准" : "省流", "NASA / " + center + (author.isBlank() ? "" : " · " + author),
                        "NASA 媒体使用指引", "https://images.nasa.gov/details/" + key, NASA.label, title, 0, 0);
            }
        }
        throw unavailable();
    }

    private static String license(String url) {
        Matcher link = CC.matcher(url);
        if (!link.matches()) throw unavailable();
        if (link.group(2) != null) return "CC " + link.group(2).toUpperCase(Locale.ROOT) + " " + link.group(4);
        if (!link.group(4).equals("1.0")) throw unavailable();
        return link.group(3).equalsIgnoreCase("zero") ? "CC0" : "Public Domain Mark";
    }

    private static boolean restricted(JsonNode node, String field) {
        return node.has(field) && !node.path(field).asText().matches("(?i)false|0|no");
    }

    private static VideoOrigin archive(DiscoveryHttp http, String id, boolean compact) throws IOException {
        JsonNode result = http.videoMetadata(URI.create("https://archive.org/metadata/" + id));
        JsonNode meta = result.path("metadata");
        String title = plain(meta.path("title"), 180);
        String label = license(meta.path("licenseurl").asText(""));
        String author = plain(meta.path("creator"), 150);
        String server = result.path("server").asText("");
        String dir = result.path("dir").asText("");
        if (!id.equals(meta.path("identifier").asText()) || !"movies".equals(meta.path("mediatype").asText())
                || title.isBlank() || (label.startsWith("CC BY") && author.isBlank())
                || restricted(result, "is_dark") || restricted(meta, "access-restricted-item")
                || restricted(meta, "private") || restricted(result, "is_restricted")
                || !server.matches("(?:ia|dn)[0-9]{4,9}(?:\\.(?:us|ca))?\\.archive\\.org")
                || !dir.matches("/[0-9]{1,3}/items/" + Pattern.quote(id))) throw unavailable();
        VideoOrigin best = null;
        int score = Integer.MAX_VALUE;
        for (JsonNode file : result.path("files")) {
            String filename = file.path("name").asText("");
            long size = file.path("size").asLong(0);
            if (!filename.matches("(?i)[a-z0-9_-][a-z0-9._ ()-]{0,220}\\.(mp4|webm)") || filename.contains("..")
                    || restricted(file, "private") || restricted(file, "restricted") || size < 128) continue;
            int height = file.path("height").asInt();
            if (height < 0 || height > 4320) continue;
            boolean mp4 = filename.toLowerCase(Locale.ROOT).endsWith(".mp4");
            int rank = Math.abs((height == 0 ? 144 : height) - (compact ? 240 : 720)) + (mp4 ? 0 : 100);
            if (rank > score || (rank == score && best != null && best.size() <= size)) continue;
            score = rank;
            double seconds = file.path("length").asDouble(0);
            best = new VideoOrigin(URI.create("https://" + server + dir + "/" + enc(filename)),
                    mp4 ? "video/mp4" : "video/webm", height > 0 ? height + "p" : "原档", author,
                    label, "https://archive.org/details/" + id, ARCHIVE.label, title, size,
                    seconds > 0 && seconds <= 86400 ? seconds : 0);
        }
        if (best == null) throw unavailable();
        return best;
    }

    private static VideoOrigin commons(DiscoveryHttp http, String id) throws IOException {
        JsonNode page = http.query(COMMONS, "action=query&format=json&formatversion=2&pageids=" + id
                + "&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata"
                + "&iiextmetadatafilter=LicenseShortName%7CArtist%7CLicenseUrl", null)
                .path("query").path("pages").path(0);
        String title = plain(page.path("title"), 200).replaceFirst("(?i)^File:", "").replaceFirst("(?i)\\.webm$", "");
        JsonNode info = page.path("imageinfo").path(0);
        JsonNode meta = info.path("extmetadata");
        String author = plain(meta.path("Artist").path("value"), 150);
        String shortName = plain(meta.path("LicenseShortName").path("value"), 70);
        String label = shortName.equalsIgnoreCase("Public domain") ? "Public domain"
                : license(meta.path("LicenseUrl").path("value").asText(""));
        long size = info.path("size").asLong();
        if (!id.equals(page.path("pageid").asText()) || page.path("ns").asInt() != 6 || title.isBlank()
                || !"video/webm".equals(info.path("mime").asText()) || size < 128
                || (label.startsWith("CC BY") && (author.isBlank() || !shortName.equalsIgnoreCase(label)))) throw unavailable();
        URI url = URI.create(info.path("url").asText("").split("[?#]", 2)[0]);
        String path = url.getPath();
        if (!"https".equals(url.getScheme()) || !COMMONS_HOST.equals(url.getRawAuthority())
                || path == null || path.contains("..") || path.contains("\\") || path.contains("%")
                || path.codePoints().anyMatch(Character::isISOControl)
                || !path.matches("/wikipedia/commons/[0-9a-f]/[0-9a-f]{2}/[^/]{1,320}\\.(?i:webm)")) throw unavailable();
        int height = info.path("height").asInt();
        double seconds = info.path("duration").asDouble();
        return new VideoOrigin(URI.create(url.toASCIIString()), "video/webm", height > 0 ? height + "p" : "原档",
                author, label, "https://commons.wikimedia.org/?curid=" + id, COMMONS.label, title, size,
                seconds > 0 && seconds <= 86400 ? seconds : 0);
    }
}
