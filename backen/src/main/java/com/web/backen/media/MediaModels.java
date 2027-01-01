package com.web.backen.media;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

import java.util.List;

/** Wire types deliberately omit storage paths, owner IDs and other viewers' progress. */
final class MediaModels {
    private MediaModels() {}

    record Library(List<Series> series, List<Bookmark> bookmarks, List<Upload> uploads, Quota quota,
                   List<VideoCopy> copies) {}

    record VideoCopy(String id, String sourceId, String title, boolean compact, long bytes, long offset,
                     long updatedAt, String seriesId, @JsonIgnore String revision) {}

    record Series(String id, String title, String description, String kind, List<String> tags,
                  String coverUrl, boolean shared, boolean mine, long createdAt, long updatedAt,
                  List<Episode> episodes, Source source) {}

    record Source(String name, String title, String url, String license) {}

    record Episode(String id, String title, String description, int order, double duration, long bytes,
                   String mime, String streamUrl, long createdAt, Progress progress) {}

    record Progress(double position, double duration, boolean finished, long updatedAt) {}

    record Bookmark(String id, String title, String url, String source, String description, long createdAt,
                    String license) {}

    record Upload(String id, String seriesId, String filename, long bytes, long offset, String title,
                  String description, double duration, long updatedAt,
                  @JsonInclude(JsonInclude.Include.NON_NULL) String requestId) {}

    record Proof(long offset, int blockBytes, List<String> hashes) {}
    record Resume(@JsonUnwrapped Upload upload, @JsonInclude(JsonInclude.Include.NON_NULL) Proof proof) {}

    record Quota(long usedBytes, long reservedBytes, long maxBytes, long maxFileBytes,
                 long maxCoverBytes, int chunkBytes) {}

    /** Internal binary descriptors are never serialized. */
    record Asset(String id, long bytes, String mime, byte[] image) {}
}
