package com.web.backen.translate;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.AuthUser;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.QuotaService;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.config.TranslationConfig;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Autowired;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.io.InputStream;
import java.nio.channels.FileChannel;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.Stream;

@Service
public class TranslationService {

    private static final Logger log = LoggerFactory.getLogger(TranslationService.class);
    private static final int STABLE_LONG_DOCUMENT_CHUNK_PAGES = 1;
    private static final int STABLE_LONG_DOCUMENT_MIN_PAGES = 50;
    private final PdfParseService pdfParseService;
    private final BabelDocService babelDocService;
    private final TranslationConfig config;
    private final ObjectMapper objectMapper;
    private final QuotaService quotaService;
    private final ImageTranslationService imageTranslationService;
    private final RuntimeConfigService runtimeConfig;
    private final ConcurrentHashMap<String, TranslationSession> sessions = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, CopyOnWriteArrayList<SseEmitter>> emitters = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Future<?>> taskFutures = new ConcurrentHashMap<>();
    private final ThreadPoolExecutor executor;
    private Path storageDir;

    public TranslationService(PdfParseService pdfParseService, BabelDocService babelDocService,
                              TranslationConfig config, ObjectMapper objectMapper) {
        this(pdfParseService, babelDocService, config, objectMapper, null, null, null);
    }

    public TranslationService(PdfParseService pdfParseService, BabelDocService babelDocService,
                              TranslationConfig config, ObjectMapper objectMapper, QuotaService quotaService) {
        this(pdfParseService, babelDocService, config, objectMapper, quotaService, null, null);
    }

    public TranslationService(PdfParseService pdfParseService, BabelDocService babelDocService,
                              TranslationConfig config, ObjectMapper objectMapper, QuotaService quotaService,
                              ImageTranslationService imageTranslationService) {
        this(pdfParseService, babelDocService, config, objectMapper, quotaService, imageTranslationService, null);
    }

    @Autowired
    public TranslationService(PdfParseService pdfParseService, BabelDocService babelDocService,
                              TranslationConfig config, ObjectMapper objectMapper, QuotaService quotaService,
                              ImageTranslationService imageTranslationService, RuntimeConfigService runtimeConfig) {
        this.pdfParseService = pdfParseService;
        this.babelDocService = babelDocService;
        this.config = config;
        this.objectMapper = objectMapper;
        this.quotaService = quotaService;
        this.imageTranslationService = imageTranslationService;
        this.runtimeConfig = runtimeConfig;
        this.executor = new ThreadPoolExecutor(
                1, 1, 0L, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(Math.max(1, config.getQueueCapacity())),
                runnable -> {
                    Thread thread = new Thread(runnable, "translation-worker");
                    thread.setDaemon(true);
                    return thread;
                },
                new ThreadPoolExecutor.AbortPolicy());
    }

    @PostConstruct
    public void initialize() throws IOException {
        storageDir = Path.of(config.getStorageDir()).toAbsolutePath().normalize();
        Files.createDirectories(storageDir);
        List<TranslationSession> recoveredSessions = loadRecentSessions();
        reconcilePendingRefunds();
        cleanupHistory();
        resumeIncompleteSessions(recoveredSessions);
        log.info("翻译队列已启动: workers=1, queueCapacity={}, maxPerUserHistory={}, maxTotalHistory={}, storage={}",
                config.getQueueCapacity(), maxPerUserHistory(), maxTotalHistory(), storageDir);
    }

    @PreDestroy
    public void shutdown() {
        executor.shutdownNow();
    }

    public TranslationSession createSessionPreview(String fileName, InputStream pdfStream) throws Exception {
        return createSessionPreview(fileName, pdfStream, 0);
    }

    public TranslationSession createSessionPreview(String fileName, InputStream pdfStream, long userId) throws Exception {
        return createSessionPreview(fileName, "application/pdf", pdfStream, userId);
    }

    public TranslationSession createSessionPreview(String fileName, String contentType,
                                                   InputStream inputStream, long userId) throws Exception {
        assertDeploymentNotLocked();
        TranslationFileSupport.FileDescriptor descriptor = TranslationFileSupport.describe(fileName);
        if (descriptor.kind() == TranslationFileSupport.InputKind.IMAGE && imageTranslationService == null) {
            throw new IllegalStateException("图片翻译服务未启用");
        }
        String taskId = UUID.randomUUID().toString().substring(0, 8);
        Path taskDir = Files.createDirectories(storageDir.resolve(taskId));
        Path inputPath = descriptor.kind() == TranslationFileSupport.InputKind.IMAGE
                ? taskDir.resolve("input-image." + descriptor.extension())
                : taskDir.resolve("input.pdf");
        try (InputStream input = inputStream) {
            Files.copy(input, inputPath, StandardCopyOption.REPLACE_EXISTING);
        }

        try {
            int totalPages;
            if (descriptor.kind() == TranslationFileSupport.InputKind.IMAGE) {
                imageTranslationService.inspect(inputPath);
                totalPages = 1;
            } else {
                totalPages = pdfParseService.getTotalPages(inputPath);
            }
            TranslationSession session = new TranslationSession(taskId, fileName, taskDir);
            session.setInputKind(descriptor.kind() == TranslationFileSupport.InputKind.IMAGE ? "image" : "pdf");
            session.setInputExtension(descriptor.extension());
            session.setUserId(userId);
            session.setTotalPages(totalPages);
            session.setPageRange(1, totalPages);
            if (descriptor.kind() == TranslationFileSupport.InputKind.PDF) {
                PdfParseService.PdfTextQuality textQuality = pdfParseService.analyzeTextQuality(inputPath);
                if (textQuality != null && textQuality.suspicious()) {
                    session.setTextQualitySuspicious(true);
                    session.setTextQualityWarning(textQuality.warning());
                }
            }
            sessions.put(taskId, session);
            saveMetadata(session);
            cleanupHistory();
            log.info("创建翻译预览: taskId={}, file={}, inputKind={}, totalPages={}",
                    taskId, fileName, session.getInputKind(), totalPages);
            return session;
        } catch (Exception e) {
            deleteRecursively(taskDir);
            throw e;
        }
    }

    public TranslationSession startTranslation(String taskId, int startPage, int endPage, String fontFamily,
                                               int qps) {
        return startTranslation(taskId, startPage, endPage, fontFamily, qps, null);
    }

    public TranslationSession startTranslation(String taskId, int startPage, int endPage, String fontFamily,
                                               int qps, AuthUser user) {
        assertDeploymentNotLocked();
        TranslationSession session = requireSession(taskId);
        synchronized (session) {
            if (user != null && !user.isRoot() && session.getUserId() != user.id()) {
                throw new IllegalArgumentException("任务不存在");
            }
            if (sessions.get(taskId) != session) throw new IllegalArgumentException("任务不存在");
            if (Set.of("creating", "queued", "translating", "completed", "cancelled").contains(session.getStatus())) {
                return session;
            }
            // A retry reuses the task directory. Never replace its previous spend ID while a refund is outstanding.
            if (session.isRefundPending()) {
                try {
                    refundIfNeeded(session, "翻译重试前补偿额度");
                } catch (RuntimeException error) {
                    throw new IllegalStateException("上次翻译的积分仍待返还，请稍后重试");
                }
                if (session.isRefundPending()) throw new IllegalStateException("上次翻译的积分仍待返还，请稍后重试");
            }
            int effectiveStart = Math.max(1, startPage);
            int effectiveEnd = Math.min(endPage, session.getTotalPages());
            if (effectiveStart > effectiveEnd) {
                throw new IllegalArgumentException("页面范围无效");
            }

            session.setPageRange(effectiveStart, effectiveEnd);
            session.setFontFamily(validateFontFamily(fontFamily));
            session.setQps(validateQps(qps));
            session.setRequestedQps(session.getQps());
            session.setResourceDowngraded(false);
            session.setResourceDowngradeReason(null);
            session.setResourceDowngradeCount(0);
            session.setSinglePageFallback(false);
            session.setKeptSourceWarning(null);
            session.setQuotaRequired(user != null && quotaService != null && !user.isRoot());
            session.setCreationReady(true);
            session.setStatus("creating");
            session.setProgressStage("creating");
            saveMetadata(session);
            try {
                if (user != null && quotaService != null && !user.isRoot()) {
                    int cost = (effectiveEnd - effectiveStart + 1) * quotaService.translationCreditPerPage();
                    long tx = quotaService.spend(user.id(), cost, "TRANSLATION", taskId, "翻译 " + (effectiveEnd - effectiveStart + 1) + " 页");
                    session.setUserId(user.id());
                    session.setCreditCost(cost);
                    session.setCreditTransactionId(tx);
                    session.setCreditRefunded(false);
                    saveMetadata(session);
                }
            } catch (RuntimeException e) {
                session.setStatus("preview");
                session.setProgressStage("");
                saveMetadata(session);
                throw e;
            }
            session.setErrorMessage(null);
            session.setProgress(0);
            session.setProgressStage("queued");
            session.setStatus("queued");
            saveMetadata(session);
            try {
                enqueue(session);
            } catch (RejectedExecutionException e) {
                try {
                    refundIfNeeded(session, "翻译队列已满自动退回额度");
                } catch (RuntimeException error) {
                    session.setRefundPending(true);
                    session.setRefundError("退款待重试");
                }
                session.setStatus(session.isRefundPending() ? "error" : "preview");
                session.setProgressStage(session.isRefundPending() ? "error" : "");
                session.setErrorMessage("翻译队列已满，请稍后重新提交");
                saveMetadata(session);
                throw new IllegalStateException("翻译队列已满，请等待前面的任务完成后再提交");
            }
        }

        updateQueuePositions();
        emit(session, "queued", Map.of(
                "message", "任务已进入后台队列",
                "queuePosition", session.getQueuePosition()));
        log.info("提交 BabelDOC 翻译队列: taskId={}, pages={}-{}, fontFamily={}, qps={}, queuePosition={}",
                taskId, effectiveStart(session), effectiveEnd(session), session.getFontFamily(),
                session.getQps(), session.getQueuePosition());
        return session;
    }

    public TranslationSession getSession(String taskId) {
        updateQueuePositions();
        return sessions.get(taskId);
    }

    public long latestTaskUpdateAt() {
        return sessions.values().stream().mapToLong(TranslationSession::getUpdatedAt).max().orElse(0L);
    }

    private void assertDeploymentNotLocked() {
        String configured = System.getenv("DEPLOYMENT_LOCK_PATH");
        Path lock = configured == null || configured.isBlank()
                ? Path.of("").toAbsolutePath().resolve("../.run/deployment.lock").normalize()
                : Path.of(configured).toAbsolutePath().normalize();
        if (Files.exists(lock)) {
            throw new IllegalStateException("系统正在发布更新，请稍后重新提交任务");
        }
    }

    public boolean canAccess(TranslationSession session, AuthUser user) {
        return session != null && user != null && (user.isRoot() || session.getUserId() == user.id());
    }

    public List<TranslationSession> getRecentSessions() {
        updateQueuePositions();
        return sessions.values().stream()
                .filter(session -> !"preview".equals(session.getStatus()))
                .sorted(Comparator.comparingLong(TranslationSession::getCreatedAt).reversed())
                .limit(Math.max(1, config.getMaxHistory()))
                .toList();
    }

    public List<TranslationSession> getRecentSessions(AuthUser user) {
        updateQueuePositions();
        int limit = user != null && user.isRoot() ? maxTotalHistory() : maxPerUserHistory();
        return sessions.values().stream()
                .filter(session -> !"preview".equals(session.getStatus()))
                .filter(session -> user != null && (user.isRoot() || session.getUserId() == user.id()))
                .sorted(Comparator.comparingLong(TranslationSession::getCreatedAt).reversed())
                .limit(Math.max(1, limit))
                .toList();
    }

    public void subscribe(String taskId, SseEmitter emitter) {
        TranslationSession session = sessions.get(taskId);
        if (session == null) {
            sendAndComplete(emitter, "task-error", Map.of("message", "任务不存在"));
            return;
        }

        emitters.computeIfAbsent(taskId, ignored -> new CopyOnWriteArrayList<>()).add(emitter);
        Runnable remove = () -> removeEmitter(taskId, emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(error -> remove.run());
        sendSnapshot(session, emitter);
    }

    public String buildDownloadContent(String taskId) {
        TranslationSession session = requireCompletedSession(taskId);
        if (session.isImageInput()) {
            if (!Files.isRegularFile(session.getTranslatedTextPath())) {
                throw new IllegalStateException("图片翻译文本尚未生成");
            }
            try {
                return Files.readString(session.getTranslatedTextPath());
            } catch (IOException e) {
                throw new IllegalStateException("读取图片翻译文本失败: " + e.getMessage(), e);
            }
        }
        Path translatedPdf = session.getTranslatedPdfPath();
        if (!Files.isRegularFile(translatedPdf)) {
            throw new IllegalStateException("BabelDOC 翻译 PDF 尚未生成");
        }
        try (var document = Loader.loadPDF(translatedPdf.toFile())) {
            return new PDFTextStripper().getText(document);
        } catch (IOException e) {
            throw new IllegalStateException("提取中文 TXT 失败: " + e.getMessage(), e);
        }
    }

    public Path getTranslatedPdf(String taskId, String mode) {
        TranslationSession session = requireCompletedSession(taskId);
        if (!Set.of("translated", "bilingual").contains(mode)) {
            throw new IllegalArgumentException("不支持的 PDF 模式: " + mode);
        }
        Path pdf = "bilingual".equals(mode) ? session.getBilingualPdfPath() : session.getTranslatedPdfPath();
        if (!Files.isRegularFile(pdf)) {
            throw new IllegalStateException("BabelDOC 翻译 PDF 尚未生成");
        }
        return pdf;
    }

    public Path getTranslatedImage(String taskId, String mode) {
        TranslationSession session = requireCompletedSession(taskId);
        if (!session.isImageInput()) {
            throw new IllegalArgumentException("当前任务不是图片翻译");
        }
        if (!Set.of("translated", "bilingual").contains(mode)) {
            throw new IllegalArgumentException("不支持的图片模式: " + mode);
        }
        Path image = "bilingual".equals(mode)
                ? session.getBilingualImagePath() : session.getTranslatedImagePath();
        if (!Files.isRegularFile(image)) {
            throw new IllegalStateException("图片翻译结果尚未生成");
        }
        return image;
    }

    public String buildTextDownloadFileName(String taskId) {
        TranslationSession session = requireCompletedSession(taskId);
        return safeBaseName(session.getFileName()) + "-翻译结果.txt";
    }

    public String buildPdfDownloadFileName(String taskId, String mode) {
        TranslationSession session = requireCompletedSession(taskId);
        String suffix = "bilingual".equals(mode) ? "-双语对照版.pdf" : "-翻译版.pdf";
        return safeBaseName(session.getFileName()) + suffix;
    }

    public String buildImageDownloadFileName(String taskId, String mode) {
        TranslationSession session = requireCompletedSession(taskId);
        if (!session.isImageInput()) {
            throw new IllegalArgumentException("当前任务不是图片翻译");
        }
        String suffix = "bilingual".equals(mode) ? "-双语对照版.png" : "-翻译版.png";
        return safeBaseName(session.getFileName()) + suffix;
    }

    private void enqueue(TranslationSession session) {
        String id = session.getTaskId();
        // A retry can start while the previous invocation is finishing its housekeeping.
        FutureTask<Void> future = new FutureTask<>(() -> runTranslation(session), null) {
            @Override protected void done() { taskFutures.remove(id, this); }
        };
        taskFutures.put(id, future);
        try { executor.execute(future); }
        catch (RejectedExecutionException error) {
            taskFutures.remove(id, future);
            throw error;
        }
    }

    private void runTranslation(TranslationSession session) {
        synchronized (session) {
            if ("cancelled".equals(session.getStatus())) return;
            session.setStatus("translating");
            session.setProgressStage("starting");
            session.setQueuePosition(0);
            session.setCompletedAt(0);
            saveMetadata(session);
        }
        updateQueuePositions();
        emit(session, "layout", Map.of("message", session.isImageInput()
                ? "正在使用视觉模型识别图片文字并生成译文图像"
                : "正在使用 BabelDOC 分析版面、翻译并重建 PDF"));

        while (!"cancelled".equals(session.getStatus())) {
            try {
                // A pressure-triggered process has just been terminated.  Waiting here is
                // essential: translatePdf otherwise starts its first pending chunk before
                // its between-chunk recovery gate has a chance to run.
                if (!session.isImageInput() && session.isResourceDowngraded()) {
                    emit(session, "progress", Map.of(
                            "progress", session.getProgress(),
                            "stage", "resource-recovery",
                            "stageLabel", stageLabel("resource-recovery"),
                            "current", 0,
                            "total", 0,
                            "qps", session.getQps()));
                    babelDocService.awaitResourceRecovery();
                }
                BabelDocService.TranslationResult result = null;
                if (session.isImageInput()) {
                    imageTranslationService.translateImage(
                            session.getInputImagePath(), session.getTaskDir(), session.getFileName(), session.getFontFamily(),
                            progress -> sendProgress(session, progress));
                } else {
                    int pages = session.getEndPage() - session.getStartPage() + 1;
                    if (session.isSinglePageFallback()) {
                        // Keep the conservative QPS for every remaining page.  The normal
                        // long-document mode can restore requested QPS after its first
                        // recovery chunk, but this path is entered only after stable QPS
                        // itself has exhausted the available memory headroom.
                        result = babelDocService.translatePdf(session.getInputPdfPath(), session.getTaskDir(), session.getFileName(),
                                session.getStartPage(), session.getEndPage(), session.getFontFamily(), session.getQps(),
                                session.getQps(), STABLE_LONG_DOCUMENT_CHUNK_PAGES,
                                progress -> sendProgress(session, progress));
                    } else if (session.getQps() <= stableQps() && pages >= STABLE_LONG_DOCUMENT_MIN_PAGES) {
                        result = babelDocService.translatePdf(session.getInputPdfPath(), session.getTaskDir(), session.getFileName(),
                                session.getStartPage(), session.getEndPage(), session.getFontFamily(), session.getQps(),
                                session.getRequestedQps(), STABLE_LONG_DOCUMENT_CHUNK_PAGES,
                                progress -> sendProgress(session, progress));
                    } else {
                        result = babelDocService.translatePdf(session.getInputPdfPath(), session.getTaskDir(), session.getFileName(),
                                session.getStartPage(), session.getEndPage(), session.getFontFamily(), session.getQps(),
                                progress -> sendProgress(session, progress));
                    }
                }
                synchronized (session) {
                    if ("cancelled".equals(session.getStatus())) break;
                    // Partial delivery is charged as a full task. The warning identifies the affected pages.
                    session.setKeptSourceWarning(result == null ? null : BabelDocService.keptSourceWarning(result.paragraphs()));
                    session.setProgress(100);
                    session.setProgressStage("completed");
                    session.setCompletedAt(System.currentTimeMillis());
                    session.setStatus("completed");
                    saveMetadata(session);
                }
                emit(session, "done", Map.of("taskId", session.getTaskId()));
                completeEmitters(session.getTaskId());
                break;
            } catch (BabelDocService.ResourcePressureException e) {
                synchronized (session) {
                    if ("cancelled".equals(session.getStatus())) break;
                    if (downgradeForResourcePressure(session, e)) continue;
                    failTranslation(session, e);
                }
                break;
            } catch (Exception e) {
                synchronized (session) {
                    if ("cancelled".equals(session.getStatus())) break;
                    failTranslation(session, e);
                }
                break;
            } finally {
                cleanupHistory();
                updateQueuePositions();
            }
        }
    }

    public void cancel(String taskId, AuthUser user) {
        TranslationSession session = getSession(taskId);
        if (!canAccess(session, user)) throw new AuthException(403, "无权访问该任务");
        synchronized (session) {
            if (!Set.of("queued", "translating").contains(session.getStatus())) throw new IllegalStateException("当前任务无法取消");
            session.setStatus("cancelled"); session.setProgressStage("cancelled"); session.setErrorMessage("已由用户取消"); session.setCompletedAt(System.currentTimeMillis());
            try { refundIfNeeded(session, "翻译任务已取消退回额度"); } catch (RuntimeException e) { session.setRefundPending(true); session.setRefundError("退款待重试"); }
            saveMetadata(session);
        }
        Future<?> future = taskFutures.remove(taskId); if (future != null) future.cancel(true);
        emit(session, "cancelled", Map.of("message", "任务已取消")); completeEmitters(taskId); updateQueuePositions(); cleanupHistory();
    }

    private boolean downgradeForResourcePressure(TranslationSession session, BabelDocService.ResourcePressureException e) {
        int stableQps = stableQps();
        int failedQps = e.getQps() > 0 ? e.getQps() : session.getQps();
        if (failedQps <= stableQps && (!session.isImageInput()
                && !session.isSinglePageFallback()
                && session.getEndPage() > session.getStartPage())) {
            log.warn("稳定模式仍触发资源保护，切换为单页分片重试: taskId={}, qps={}, reason={}",
                    session.getTaskId(), failedQps, e.getMessage());
            session.setSinglePageFallback(true);
            session.setResourceDowngraded(true);
            session.setResourceDowngradeReason(e.getMessage());
            session.setResourceDowngradeCount(session.getResourceDowngradeCount() + 1);
            session.setProgress(0);
            session.setProgressStage("single-page-fallback");
            session.setStatus("translating");
            saveMetadata(session);
            emit(session, "progress", Map.of(
                    "progress", 0,
                    "stage", "single-page-fallback",
                    "stageLabel", stageLabel("single-page-fallback"),
                    "current", 0,
                    "total", 0,
                    "qps", session.getQps(),
                    "resourceDowngraded", true,
                    "resourceDowngradeReason", session.getResourceDowngradeReason()));
            return true;
        }
        if (failedQps <= stableQps) {
            return false;
        }

        log.warn("翻译任务触发资源保护，自动降级重试: taskId={}, qps={} -> {}, reason={}",
                session.getTaskId(), failedQps, stableQps, e.getMessage());
        session.setResourceDowngraded(true);
        session.setResourceDowngradeReason(e.getMessage());
        session.setResourceDowngradeCount(session.getResourceDowngradeCount() + 1);
        session.setQps(stableQps);
        session.setProgress(0);
        session.setProgressStage("resource-downgrade");
        session.setStatus("translating");
        saveMetadata(session);
        emit(session, "progress", Map.of(
                "progress", 0,
                "stage", "resource-downgrade",
                "stageLabel", stageLabel("resource-downgrade"),
                "current", 0,
                "total", 0,
                "qps", session.getQps(),
                "resourceDowngraded", true,
                "resourceDowngradeReason", session.getResourceDowngradeReason()));
        return true;
    }

    private void failTranslation(TranslationSession session, Exception e) {
        log.error("翻译任务失败: taskId={}", session.getTaskId(), e);
        try {
            refundIfNeeded(session, "翻译任务失败自动退回额度");
        } catch (RuntimeException refundError) {
            session.setRefundPending(true);
            session.setRefundError(refundError.getMessage());
        }
        String userMessage = userFacingErrorMessage(e);
        session.setStatus("error");
        // Keep subprocess diagnostics in the server log only. Session metadata is returned
        // by both SSE and status/history APIs, so it must never contain a stack trace or path.
        session.setErrorMessage(userMessage);
        session.setProgressStage("error");
        saveMetadata(session);
        emit(session, "task-error", Map.of("message", userMessage));
        completeEmitters(session.getTaskId());
    }

    static String userFacingErrorMessage(Exception error) {
        return FailureReasons.describe(error);
    }

    private void refundIfNeeded(TranslationSession session, String reason) {
        if (quotaService == null || session.getCreditTransactionId() == null || session.isCreditRefunded()) return;
        quotaService.refund(session.getCreditTransactionId(), reason);
        session.setCreditRefunded(true);
        session.setRefundPending(false);
        session.setRefundError(null);
        saveMetadata(session);
    }

    private String safeBaseName(String fileName) {
        String name = fileName == null ? "" : fileName;
        name = name.replaceAll("[\\\\/\\r\\n\\t\\p{Cntrl}\"]", "_").trim();
        name = name.replaceFirst("(?i)\\.(pdf|png|jpe?g|gif|bmp)$", "").trim();
        name = name.replaceAll("^[. ]+|[. ]+$", "");
        if (name.isBlank()) {
            name = "翻译结果";
        }
        return name.length() > 120 ? name.substring(0, 120).trim() : name;
    }

    private void sendProgress(TranslationSession session, BabelDocService.ProgressUpdate progress) {
        if (!"translating".equals(session.getStatus())) return;
        if (Double.compare(session.getProgress(), progress.progress()) == 0
                && Objects.equals(session.getProgressStage(), progress.stage())) {
            return;
        }
        session.setProgress(progress.progress());
        session.setProgressStage(progress.stage());
        emit(session, "progress", Map.of(
                "progress", progress.progress(),
                "stage", progress.stage(),
                "stageLabel", stageLabel(progress.stage()),
                "current", progress.current(),
                "total", progress.total(),
                "qps", session.getQps(),
                "resourceDowngraded", session.isResourceDowngraded(),
                "resourceDowngradeReason", session.getResourceDowngradeReason() == null
                        ? "" : session.getResourceDowngradeReason()));
    }

    private void sendSnapshot(TranslationSession session, SseEmitter emitter) {
        String status = session.getStatus();
        if ("completed".equals(status)) {
            sendAndComplete(emitter, "done", Map.of("taskId", session.getTaskId()));
        } else if ("error".equals(status) || "cancelled".equals(status)) {
            sendAndComplete(emitter, "task-error", Map.of("message",
                    session.getErrorMessage() == null ? "翻译失败" : session.getErrorMessage()));
        } else if ("queued".equals(status)) {
            send(emitter, "queued", Map.of(
                    "message", "任务正在等待后台翻译",
                    "queuePosition", session.getQueuePosition()));
        } else {
            send(emitter, "progress", Map.of(
                    "progress", session.getProgress(),
                    "stage", session.getProgressStage(),
                    "stageLabel", stageLabel(session.getProgressStage()),
                    "current", 0,
                    "total", 0,
                    "qps", session.getQps(),
                    "resourceDowngraded", session.isResourceDowngraded(),
                    "resourceDowngradeReason", session.getResourceDowngradeReason() == null
                            ? "" : session.getResourceDowngradeReason()));
        }
    }

    private void emit(TranslationSession session, String eventName, Object data) {
        List<SseEmitter> taskEmitters = emitters.get(session.getTaskId());
        if (taskEmitters == null) return;
        taskEmitters.forEach(emitter -> {
            if (!send(emitter, eventName, data)) {
                removeEmitter(session.getTaskId(), emitter);
            }
        });
    }

    private boolean send(SseEmitter emitter, String eventName, Object data) {
        try {
            emitter.send(SseEmitter.event().name(eventName).data(data));
            return true;
        } catch (IOException | IllegalStateException e) {
            return false;
        }
    }

    private void sendAndComplete(SseEmitter emitter, String eventName, Object data) {
        send(emitter, eventName, data);
        emitter.complete();
    }

    private void removeEmitter(String taskId, SseEmitter emitter) {
        List<SseEmitter> taskEmitters = emitters.get(taskId);
        if (taskEmitters == null) return;
        taskEmitters.remove(emitter);
        if (taskEmitters.isEmpty()) emitters.remove(taskId, taskEmitters);
    }

    private void completeEmitters(String taskId) {
        List<SseEmitter> taskEmitters = emitters.remove(taskId);
        if (taskEmitters != null) taskEmitters.forEach(SseEmitter::complete);
    }

    private void updateQueuePositions() {
        List<TranslationSession> queued = sessions.values().stream()
                .filter(session -> "queued".equals(session.getStatus()))
                .sorted(Comparator.comparingLong(TranslationSession::getCreatedAt))
                .toList();
        for (int index = 0; index < queued.size(); index++) {
            queued.get(index).setQueuePosition(index + 1);
        }
    }

    private List<TranslationSession> loadRecentSessions() {
        List<TranslationSession> incompleteSessions = new ArrayList<>();
        try (Stream<Path> taskDirs = Files.list(storageDir)) {
            taskDirs.filter(Files::isDirectory).forEach(taskDir -> {
                Path metadata = taskDir.resolve("task.json");
                if (!Files.isRegularFile(metadata)) return;
                try {
                    TranslationSession session = objectMapper.readValue(metadata.toFile(), TranslationSession.class);
                    session.setTaskDir(taskDir);
                    if ("creating".equals(session.getStatus())) {
                        reconcileCreatingSession(session);
                    }
                    if (Set.of("queued", "translating").contains(session.getStatus())) {
                        incompleteSessions.add(session);
                    }
                    sessions.put(session.getTaskId(), session);
                } catch (Exception e) {
                    log.warn("读取翻译任务记录失败: {}", metadata, e);
                }
            });
        } catch (IOException e) {
            log.warn("读取翻译任务目录失败: {}", storageDir, e);
        }
        return incompleteSessions;
    }

    private void reconcileCreatingSession(TranslationSession session) {
        if (session.isQuotaRequired() && quotaService != null) {
            if (session.isCreditRefunded()) {
                // Retry crashed before the new spend was saved. The last refunded ID cannot fund a second run.
                Long latest = quotaService.findSpendTransactionId(session.getTaskId());
                if (latest != null && !latest.equals(session.getCreditTransactionId())) {
                    session.setCreditTransactionId(latest);
                    session.setCreditRefunded(false);
                }
            } else if (session.getCreditTransactionId() == null) {
                session.setCreditTransactionId(quotaService.findSpendTransactionId(session.getTaskId()));
            }
        }
        if (!session.isCreationReady() || !Files.isRegularFile(session.getInputPath())) {
            session.setStatus("error");
            session.setProgressStage("error");
            session.setErrorMessage("服务在翻译任务资料写入完成前重启，请重新上传");
            try {
                refundIfNeeded(session, "翻译创建中断自动补偿额度");
            } catch (RuntimeException refundError) {
                session.setRefundPending(true);
                session.setRefundError(refundError.getMessage());
            }
            saveMetadata(session);
            return;
        }
        if (session.isQuotaRequired() && (session.getCreditTransactionId() == null || session.isCreditRefunded())) {
            session.setStatus("preview");
            session.setProgressStage("");
            session.setErrorMessage("服务在额度扣减完成前重启，请重新开始翻译");
            saveMetadata(session);
            return;
        }
        session.setStatus("queued");
        session.setProgressStage("queued");
        session.setErrorMessage(null);
        saveMetadata(session);
    }

    private void reconcilePendingRefunds() {
        if (quotaService == null) return;
        sessions.values().stream()
                .filter(session -> session.getCreditTransactionId() != null && !session.isCreditRefunded())
                .filter(session -> session.isRefundPending() || "error".equals(session.getStatus()))
                .forEach(session -> {
                    try {
                        refundIfNeeded(session, "翻译失败自动补偿额度");
                    } catch (RuntimeException error) {
                        session.setRefundPending(true);
                        session.setRefundError(error.getMessage());
                        saveMetadata(session);
                    }
                });
    }

    private void resumeIncompleteSessions(List<TranslationSession> incompleteSessions) {
        incompleteSessions.stream()
                .sorted(Comparator.comparingLong(TranslationSession::getCreatedAt))
                .forEach(session -> {
                    if (!Files.isRegularFile(session.getInputPath())) {
                        failRecoveredSession(session, "后端重启后未找到原始文件，请重新上传");
                        return;
                    }

                    session.setStatus("queued");
                    session.setProgress(0);
                    session.setProgressStage("queued");
                    session.setErrorMessage(null);
                    session.setCompletedAt(0);
                    saveMetadata(session);
                    try {
                        enqueue(session);
                        log.info("恢复未完成翻译任务: taskId={}, file={}", session.getTaskId(), session.getFileName());
                    } catch (RejectedExecutionException e) {
                        failRecoveredSession(session, "后端重启后翻译队列已满，请重新提交");
                    }
                });
        updateQueuePositions();
    }

    /** Recovery runs after the initial pending-refund sweep, so it must compensate immediately. */
    private void failRecoveredSession(TranslationSession session, String message) {
        session.setStatus("error");
        session.setProgressStage("error");
        session.setErrorMessage(message);
        saveMetadata(session);
        try {
            refundIfNeeded(session, "翻译恢复失败自动退回额度");
        } catch (RuntimeException refundError) {
            session.setRefundPending(true);
            session.setRefundError(refundError.getMessage());
            saveMetadata(session);
        }
    }

    private void saveMetadata(TranslationSession session) {
        Path metadata = session.getMetadataPath();
        Path temporary = null;
        try {
            Files.createDirectories(metadata.getParent());
            temporary = Files.createTempFile(metadata.getParent(), "task-", ".json.tmp");
            objectMapper.writerWithDefaultPrettyPrinter().writeValue(temporary.toFile(), session);
            try (FileChannel channel = FileChannel.open(temporary, java.nio.file.StandardOpenOption.WRITE)) {
                channel.force(true);
            }
            try {
                Files.move(temporary, metadata, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException unsupported) {
                Files.move(temporary, metadata, StandardCopyOption.REPLACE_EXISTING);
            }
            forceMetadataDirectory(metadata.getParent());
        } catch (IOException e) {
            log.warn("保存翻译任务记录失败: taskId={}", session.getTaskId(), e);
        } finally {
            if (temporary != null) {
                try {
                    Files.deleteIfExists(temporary);
                } catch (IOException ignored) {
                    // A later save or normal task-directory cleanup removes an abandoned temp file.
                }
            }
        }
    }

    /** Best effort: supported Unix filesystems persist the rename's directory entry here. */
    private void forceMetadataDirectory(Path directory) {
        try (FileChannel channel = FileChannel.open(directory, java.nio.file.StandardOpenOption.READ)) {
            channel.force(true);
        } catch (IOException | UnsupportedOperationException ignored) {
            // Some local filesystems do not permit opening a directory channel.
        }
    }

    public void cleanupHistory() {
        List<TranslationSession> previews = sessions.values().stream()
                .filter(session -> "preview".equals(session.getStatus()))
                .sorted(Comparator.comparingLong(TranslationSession::getCreatedAt).reversed())
                .toList();
        cleanupSessionsAfter(previews, Set.of("preview"));

        List<TranslationSession> terminal = sessions.values().stream()
                .filter(session -> Set.of("completed", "error", "cancelled").contains(session.getStatus()))
                .sorted(Comparator.comparingLong(TranslationSession::getCreatedAt).reversed())
                .toList();
        cleanupSessionsAfter(terminal, Set.of("completed", "error", "cancelled"));
    }

    private int maxPerUserHistory() {
        return runtimeConfig == null ? Math.max(1, config.getMaxHistory()) : runtimeConfig.translationMaxHistory();
    }

    private int maxTotalHistory() {
        return runtimeConfig == null ? Math.max(1, config.getMaxGlobalHistory()) : runtimeConfig.translationMaxGlobalHistory();
    }

    /** Previews and terminal jobs retain independent bounded lists, matching the existing task-state lifecycle. */
    private void cleanupSessionsAfter(List<TranslationSession> orderedSessions, Set<String> eligible) {
        Map<Long, Integer> perUserCounts = new HashMap<>();
        Set<String> keep = new HashSet<>();
        for (TranslationSession session : orderedSessions) {
            if (session.isRefundPending()) continue;
            long userId = session.getUserId();
            int count = perUserCounts.getOrDefault(userId, 0);
            if (count >= maxPerUserHistory()) continue;
            perUserCounts.put(userId, count + 1);
            keep.add(session.getTaskId());
        }
        int globalCount = 0;
        for (TranslationSession session : orderedSessions) {
            if (!keep.contains(session.getTaskId())) continue;
            if (globalCount++ < maxTotalHistory()) continue;
            keep.remove(session.getTaskId());
        }
        for (TranslationSession session : orderedSessions) {
            if (keep.contains(session.getTaskId())) continue;
            // Recheck under the same lock as retry/cancel. A preview can be queued after the snapshot.
            synchronized (session) {
                if (session.isRefundPending() || !eligible.contains(session.getStatus())) continue;
                if (sessions.remove(session.getTaskId(), session)) deleteRecursively(session.getTaskDir());
            }
        }
    }

    private void deleteRecursively(Path path) {
        if (path == null || !Files.exists(path)) return;
        try (Stream<Path> paths = Files.walk(path)) {
            paths.sorted(Comparator.reverseOrder()).forEach(item -> {
                try {
                    Files.deleteIfExists(item);
                } catch (IOException e) {
                    log.warn("清理翻译任务文件失败: {}", item, e);
                }
            });
        } catch (IOException e) {
            log.warn("清理翻译任务目录失败: {}", path, e);
        }
    }

    private TranslationSession requireSession(String taskId) {
        TranslationSession session = sessions.get(taskId);
        if (session == null) throw new IllegalArgumentException("任务不存在");
        return session;
    }

    private TranslationSession requireCompletedSession(String taskId) {
        TranslationSession session = requireSession(taskId);
        if (!"completed".equals(session.getStatus())) {
            throw new IllegalStateException("翻译尚未完成");
        }
        return session;
    }

    private String validateFontFamily(String fontFamily) {
        String value = fontFamily == null || fontFamily.isBlank() ? "auto" : fontFamily;
        if (!Set.of("auto", "serif", "sans-serif", "script").contains(value)) {
            throw new IllegalArgumentException("不支持的字体族: " + value);
        }
        return value;
    }

    private int validateQps(int qps) {
        int maxQps = Math.max(1, config.getMaxQps());
        if (qps < 1 || qps > maxQps) {
            throw new IllegalArgumentException("2 核 / 4 GB 服务器并发数必须在 1-" + maxQps + " 之间");
        }
        return qps;
    }

    private int stableQps() {
        int maxQps = Math.max(1, config.getMaxQps());
        return Math.max(1, Math.min(config.getStableQps(), maxQps));
    }

    private int effectiveStart(TranslationSession session) { return session.getStartPage(); }
    private int effectiveEnd(TranslationSession session) { return session.getEndPage(); }

    public String stageLabel(String stage) {
        return switch (stage) {
            case "queued" -> "等待后台翻译";
            case "starting" -> "正在启动 BabelDOC";
            case "image-loading" -> "正在读取图片";
            case "image-vision" -> "正在用视觉模型识别并翻译文字";
            case "image-render" -> "正在把译文覆盖回图片";
            case "image-export" -> "正在生成译文图像和 PDF";
            case "resource-downgrade" -> "内存压力较高，已切换稳定模式重试";
            case "single-page-fallback" -> "内存压力仍较高，已切换为逐页翻译";
            case "resource-recovery" -> "正在等待服务器内存恢复";
            case "chunk-wait" -> "正在释放内存，准备下一批";
            case "chunk-completed" -> "已完成一批页面";
            case "merge" -> "正在合并翻译结果";
            case "Parse PDF and Create Intermediate Representation" -> "解析 PDF";
            case "DetectScannedFile" -> "检测 PDF 类型";
            case "Parse Page Layout" -> "分析页面版式";
            case "Parse Tables" -> "识别表格";
            case "Parse Paragraphs" -> "识别段落";
            case "Parse Formulas and Styles" -> "识别公式与样式";
            case "Translate Paragraphs" -> "翻译正文";
            case "Typesetting" -> "重新排版";
            case "Add Fonts" -> "映射字体";
            case "Generate drawing instructions" -> "生成绘制指令";
            case "Subset font" -> "嵌入字体";
            case "Save PDF" -> "保存 PDF";
            case "completed" -> "翻译完成";
            case "error" -> "翻译失败";
            case "cancelled" -> "任务已取消";
            default -> stage == null || stage.isBlank() ? "处理中" : stage;
        };
    }
}
