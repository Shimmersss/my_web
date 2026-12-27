package com.web.backen.media;

import com.fasterxml.jackson.databind.JsonNode;
import com.web.backen.auth.AuthException;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/** Small, explicit input contract shared by catalog and upload writes. */
final class MediaInput {
    private static final Set<String> KINDS = Set.of("film", "series", "course", "audio");
    private static final Pattern PUBLIC_SOURCE = Pattern.compile(
            "https://(?:bgm\\.tv/subject/[0-9]+|www\\.tvmaze\\.com/shows/[0-9]+(?:/[A-Za-z0-9_-]+)?"
                    + "|commons\\.wikimedia\\.org/\\?curid=[0-9]+|images\\.nasa\\.gov/details/(?:[A-Za-z0-9._-]|%20)+"
                    + "|archive\\.org/details/[A-Za-z0-9_-][A-Za-z0-9._-]{0,179})");
    private static final Pattern ID = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");

    private MediaInput() {}

    static AuthException invalid(String message) {
        return new AuthException(400, message);
    }

    static AuthException missing() {
        return new AuthException(404, "内容不存在或无权访问");
    }

    static String newId() { return UUID.randomUUID().toString(); }

    static String id(String value) {
        if (value == null || !ID.matcher(value).matches()) throw missing();
        return value;
    }

    static String requestId(JsonNode data) {
        if (!data.has("requestId")) return null;
        String value = text(data, "requestId", "", 36, true);
        if (!ID.matcher(value).matches()) throw invalid("上传请求编号无效");
        UUID id = UUID.fromString(value);
        if (id.version() != 4 || id.variant() != 2) throw invalid("上传请求编号无效");
        return value;
    }

    static String title(JsonNode input, String fallback) {
        return text(input, "title", fallback, 100, true);
    }

    static String description(JsonNode input, String fallback) {
        return text(input, "description", fallback, 2000, false);
    }

    static String text(JsonNode data, String field, String fallback, int limit, boolean required) {
        JsonNode node = data.get(field);
        if (node != null && !node.isTextual()) throw invalid("请输入文字");
        String value = node == null ? fallback : node.textValue();
        if (value != null && !"filename".equals(field)) value = value.strip();
        if (value == null || (required && value.isBlank())) throw invalid("请补全必填项");
        boolean multiline = "description".equals(field);
        if (value.length() > limit) throw invalid("文字超过 " + limit + " 字");
        if (value.codePoints().anyMatch(cp -> (cp >= 0xD800 && cp <= 0xDFFF)
                || (Character.isISOControl(cp) && !(multiline && (cp == '\n' || cp == '\r' || cp == '\t'))))) {
            throw invalid("文字包含不支持的字符");
        }
        return value;
    }

    static boolean flag(JsonNode data, String key, boolean fallback) {
        JsonNode value = data.get(key);
        if (value == null) return fallback;
        if (!value.isBoolean()) throw invalid("开关值无效");
        return value.booleanValue();
    }

    static double seconds(JsonNode data, String field) {
        JsonNode value = data.get(field);
        if (value == null) return 0;
        double number = value.asDouble(-1);
        if (!value.isNumber() || !Double.isFinite(number) || number < 0 || number > 864000) {
            throw invalid("时长或进度无效");
        }
        return number;
    }

    static String kind(JsonNode data, String fallback) {
        String value = text(data, "kind", fallback, 12, true);
        if (!KINDS.contains(value)) throw invalid("不支持的内容分类");
        return value;
    }

    static List<String> tags(JsonNode data, List<String> fallback) {
        JsonNode list = data.get("tags");
        if (list == null) return fallback;
        if (!list.isArray() || list.size() > 8) throw invalid("每部作品最多 8 个标签");
        List<String> result = new ArrayList<>();
        for (JsonNode item : list) {
            String tag = item.asText("").strip();
            if (!item.isTextual() || tag.isEmpty() || tag.length() > 20 || tag.codePoints().anyMatch(cp ->
                    Character.isISOControl(cp) || (cp >= 0xD800 && cp <= 0xDFFF))) {
                throw invalid("标签需为 1 至 20 字的短语");
            }
            if (!result.contains(tag)) result.add(tag);
        }
        return List.copyOf(result);
    }

    static MediaModels.Source source(JsonNode data) {
        JsonNode source = data.get("source");
        if (source == null || source.isNull()) return null;
        if (!source.isObject()) throw invalid("来源格式无效");
        return new MediaModels.Source(text(source, "name", "", 100, true),
                text(source, "title", "", 200, true), bookmarkUrl(source),
                text(source, "license", "", 200, false));
    }

    static String sourceUrl(String value, boolean owner) {
        // A shared citation never discloses a bookmark's signed query, private host or local share URL.
        return owner || (!value.contains("..") && PUBLIC_SOURCE.matcher(value).matches()) ? value : "";
    }

    /** Source links are opaque bookmarks. Never fetch, resolve or follow them on the server. */
    static String bookmarkUrl(JsonNode data) {
        String value = text(data, "url", "", 2048, true);
        URI uri;
        try {
            uri = URI.create(value);
        } catch (IllegalArgumentException e) {
            throw invalid("请输入完整的 HTTPS 来源链接");
        }
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getRawUserInfo() != null
                || !host.matches("[a-z0-9.-]+\\.[a-z][a-z0-9-]+") || host.endsWith(".local")
                || host.endsWith(".internal") || host.endsWith(".localhost")
                || uri.getPort() > 65535 || uri.getPort() == 0) {
            throw invalid("请使用带公开域名且不附带账号密码的 HTTPS 链接");
        }
        return value;
    }
}
