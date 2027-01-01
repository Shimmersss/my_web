package com.web.backen.discovery;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.http.HttpTimeoutException;
import java.text.Normalizer;
import java.util.*;
import java.util.concurrent.*;

import static com.web.backen.discovery.DiscoverySource.*;

@Service
class DiscoveryService {
    static final long CACHE_MILLIS = 180_000;
    record Item(String id, String source, String sourceName, String title, String description, String url,
                String year, String license, String kind, String thumbnail,
                @JsonInclude(JsonInclude.Include.NON_NULL) String videoId) {}
    record Status(String id, String name, String state, int count) {}
    record Results(List<Item> items, List<Status> sources, int page, boolean hasMore) {}
    private record Query(DiscoverySource source, String text, int page, boolean licensedOnly) {}
    private record Cache(DiscoveryProviders.Page results, long until) {}

    private final DiscoveryHttp http;
    private final DiscoveryProviders providers;
    private final DiscoveryImages images;
    private final DiscoveryVideos videos;
    private final DiscoveryLimits limits;
    private final DiscoveryEpisodes episodeIndex;
    private final Map<Query, Cache> recent = new LinkedHashMap<>(64, .75f, true);
    private final ExecutorService pool = new ThreadPoolExecutor(5, 5, 30, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(15), task -> {
                Thread worker = new Thread(task, "media-catalog-source");
                worker.setDaemon(true);
                return worker;
            }, new ThreadPoolExecutor.AbortPolicy());

    DiscoveryService(DiscoveryHttp http, DiscoveryProviders providers, DiscoveryImages images, DiscoveryLimits limits,
                     DiscoveryVideos videos) {
        this.videos = videos;
        this.http = http;
        this.providers = providers;
        this.images = images;
        this.limits = limits;
        this.episodeIndex = new DiscoveryEpisodes(http, limits);
    }

    boolean videosEnabled() { return videos.enabled(); }

    boolean desktop(AuthUser actor) {
        return actor.isRoot() && http.hasDesktop();
    }

    private <T> List<Future<T>> runTasks(List<Callable<T>> tasks) {
        try {
            return pool.invokeAll(tasks, 8200, TimeUnit.MILLISECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new AuthException(503, "检索已中断");
        } catch (RejectedExecutionException busy) {
            throw new AuthException(429, "正在检索其他资源，请稍后重试");
        }
    }

    DiscoveryEpisodes.Page episodes(AuthUser actor, DiscoveryEpisodes.Request request) {
        limits.search(actor.id());
        Callable<DiscoveryEpisodes.Page> task = () -> episodeIndex.load(request);
        try {
            return runTasks(List.of(task)).get(0).get();
        } catch (ExecutionException failure) {
            if (failure.getCause() instanceof AuthException limited) throw limited;
            if (failure.getCause() instanceof HttpTimeoutException) throw new AuthException(504, "分集目录请求超时");
            throw new AuthException(502, "分集目录暂时不可用");
        } catch (CancellationException expired) {
            throw new AuthException(504, "分集目录请求超时");
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new AuthException(503, "检索已中断");
        }
    }

    Results search(AuthUser actor, String phrase, String source, int page) {
        String text = normalize(phrase);
        if (page < 1 || page > 10) throw new AuthException(400, "页码范围为 1 至 10");
        boolean videoOnly = "video".equals(source) && videos.enabled();
        List<DiscoverySource> requested = videoOnly ? List.of(NASA, COMMONS, ARCHIVE)
                : "all".equals(source) ? PUBLIC
                : List.of(known(source).orElseThrow(() -> new AuthException(400, "未支持的资源来源")));
        if (requested.contains(DESKTOP)) {
            if (!actor.isRoot()) throw new AuthException(403, "本机目录仅管理员可用");
            if (!desktop(actor)) {
                return new Results(List.of(), List.of(new Status(DESKTOP.key, DESKTOP.label, "disabled", 0)), page, false);
            }
        }
        limits.search(actor.id());
        List<Callable<DiscoveryProviders.Page>> tasks = new ArrayList<>();
        for (DiscoverySource service : requested) {
            tasks.add(() -> load(new Query(service, text, page, videoOnly && service == ARCHIVE)));
        }
        List<Future<DiscoveryProviders.Page>> replies = runTasks(tasks);
        List<Status> states = new ArrayList<>();
        List<List<DiscoveryProviders.Entry>> sections = new ArrayList<>();
        boolean more = false;
        for (int i = 0; i < replies.size(); i++) {
            DiscoverySource current = requested.get(i);
            try {
                DiscoveryProviders.Page result = replies.get(i).get();
                List<DiscoveryProviders.Entry> rows = videoOnly
                        ? result.items().stream().filter(VideoOrigin::candidate).toList() : result.items();
                states.add(new Status(current.key, current.label, "ok", rows.size()));
                sections.add(rows);
                more |= result.more();
            } catch (ExecutionException | CancellationException unavailable) {
                // Never propagate provider payloads, request URLs or connection details to the frontend.
                states.add(new Status(current.key, current.label, "failed", 0));
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new AuthException(503, "检索已中断");
            }
        }
        List<Item> items = new ArrayList<>();
        Set<String> unique = new HashSet<>();
        for (int index = 0; index < DiscoveryProviders.LIMIT; index++) {
            for (List<DiscoveryProviders.Entry> section : sections) {
                if (index >= section.size()) continue;
                DiscoveryProviders.Entry item = section.get(index);
                if (!unique.add(item.id())) continue;
                items.add(new Item(item.id(), item.source().key, item.source().label, item.title(),
                        item.description(), item.url(), item.year(), item.license(), item.kind(),
                        images.register(actor.id(), item), videos.register(actor.id(), item)));
            }
        }
        return new Results(items, states, page, page < 10 && more);
    }

    private static String normalize(String value) {
        if (value == null || value.length() > 240 || value.codePoints().anyMatch(Character::isISOControl)) {
            throw new AuthException(400, "检索词无效");
        }
        String clean = Normalizer.normalize(value, Normalizer.Form.NFKC).strip().replaceAll(" +", " ");
        if (clean.length() > 80 || clean.codePoints().noneMatch(Character::isLetterOrDigit)) {
            throw new AuthException(400, "请输入 1 至 80 字的片名或关键词");
        }
        return clean;
    }

    private DiscoveryProviders.Page load(Query query) throws IOException {
        if (query.source() != DESKTOP) {
            synchronized (recent) {
                long now = System.currentTimeMillis();
                recent.values().removeIf(value -> value.until() <= now);
                Cache hit = recent.get(query);
                if (hit != null) return hit.results();
            }
        }
        if (!limits.upstream(query.source())) throw new IOException();
        DiscoveryProviders.Page result = query.licensedOnly()
                ? providers.licensedArchive(query.text(), query.page()) : providers.fetch(query.source(), query.text(), query.page());
        // Never cache desktop contents or unavailable sources, and never write search history to disk.
        if (query.source() != DESKTOP) {
            synchronized (recent) {
                recent.put(query, new Cache(result, System.currentTimeMillis() + CACHE_MILLIS));
                while (recent.size() > 96) recent.remove(recent.keySet().iterator().next());
            }
        }
        return result;
    }

    @PreDestroy
    void stop() {
        pool.shutdownNow();
    }
}
