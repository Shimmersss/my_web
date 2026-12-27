package com.web.backen.discovery;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** No API caller supplies a network location. The desktop provider never joins a public query. */
enum DiscoverySource {
    BANGUMI("Bangumi", "api.bgm.tv", "/v0/search/subjects"),
    TVMAZE("TVmaze", "api.tvmaze.com", "/search/shows"),
    COMMONS("维基共享资源", "commons.wikimedia.org", "/w/api.php"),
    NASA("NASA", "images-api.nasa.gov", "/search"),
    ARCHIVE("Internet Archive", "archive.org", "/advancedsearch.php"),
    DESKTOP("本机资源", "", "");

    static final List<DiscoverySource> PUBLIC = List.of(BANGUMI, TVMAZE, COMMONS, NASA, ARCHIVE);

    final String key;
    final String label;
    private final String host;
    private final String path;

    DiscoverySource(String label, String host, String path) {
        this.label = label;
        this.key = name().toLowerCase(Locale.ROOT);
        this.host = host;
        this.path = path;
    }

    static Optional<DiscoverySource> known(String name) {
        for (DiscoverySource source : values()) if (source.key.equals(name)) return Optional.of(source);
        return Optional.empty();
    }

    URI endpoint(String encodedQuery) {
        if (this == DESKTOP) throw new IllegalArgumentException();
        return URI.create("https://" + host + path + "?" + encodedQuery);
    }

    /** Accept only known provider thumbnail paths, not arbitrary CDN resources or redirects. */
    URI thumbnail(String candidate) {
        if (candidate == null || candidate.isBlank() || candidate.length() > 1600 || this == DESKTOP) return null;
        try {
            URI uri = URI.create(candidate.split("[?#]", 2)[0].replace(" ", "%20"));
            if (!"https".equals(uri.getScheme()) || uri.getPort() != -1 || uri.getHost() == null
                    || uri.getRawUserInfo() != null || uri.getRawPath() == null) return null;
            String site = uri.getHost();
            String part = uri.getPath();
            String raw = uri.getRawPath().toLowerCase(Locale.ROOT);
            if (!site.equals(uri.getRawAuthority()) || raw.contains("%2f") || raw.contains("%5c")
                    || raw.contains("%25") || part.contains("..") || part.contains("\\") || part.contains("//")
                    || part.codePoints().anyMatch(Character::isISOControl)) return null;
            boolean allowed = switch (this) {
                case BANGUMI -> site.equals("lain.bgm.tv")
                        && part.matches("/(?:r/[0-9]{1,4}/)?pic/cover/[a-z]/[a-f0-9]{2}/[a-f0-9]{2}/[A-Za-z0-9_-]{1,120}\\.(?:jpg|png|webp)");
                case TVMAZE -> site.equals("static.tvmaze.com")
                        && part.matches("/uploads/images/medium_portrait/[0-9]+/[0-9]+\\.(?:jpg|png|webp)");
                case COMMONS -> (site.equals("thumb.wikimedia.org") || site.equals("upload.wikimedia.org"))
                        && part.matches("/wikipedia/commons/thumb/[0-9a-f]/[0-9a-f]{2}/[^/]+/[^/]+\\.(?:jpg|png|webp)");
                case NASA -> site.equals("images-assets.nasa.gov")
                        && part.matches("/video/[^/]+/[^/]+~(?:thumb|small)\\.(?:jpg|png|webp)");
                case ARCHIVE -> site.equals("archive.org") && part.matches("/services/img/[A-Za-z0-9_.-]{1,180}");
                case DESKTOP -> false;
            };
            return allowed ? URI.create(uri.toASCIIString()) : null;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
