package com.web.backen.translate;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.AuthUser;
import com.web.backen.auth.QuotaService;
import com.web.backen.config.TranslationConfig;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TranslationServiceTest {

    @Test
    void hidesBabelDocDiagnosticsFromUsers() {
        String raw = "BabelDOC 执行失败: MuPDF error: cannot parse object (5 0 R) "
                + "Traceback (most recent call last): /home/admin/web-homepage";

        assertEquals("PDF 文件无法解析（文件可能损坏或加密），请更换文件后重试",
                TranslationService.userFacingErrorMessage(new IllegalStateException(raw)));
    }

    @TempDir
    Path tempDir;

    @Test
    void rootRecentHistoryUsesGlobalLimitWhileUsersUsePerUserLimit() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(1);
        config.setMaxGlobalHistory(4);
        when(pdfParseService.getTotalPages(any(Path.class))).thenReturn(1);

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        service.initialize();
        try {
            for (long userId = 2; userId <= 5; userId++) {
                TranslationSession session = service.createSessionPreview(
                        "user-" + userId + ".pdf", new ByteArrayInputStream("pdf".getBytes()), userId);
                session.setStatus("completed");
            }
            AuthUser root = new AuthUser(1, "root", "ROOT", 0, true);
            AuthUser user = new AuthUser(2, "user2", "USER", 0, true);
            assertEquals(4, service.getRecentSessions(root).size());
            assertEquals(1, service.getRecentSessions(user).size());
            assertEquals(2, service.getRecentSessions(user).get(0).getUserId());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void pendingCreditSurvivesHistoryPressureAndCannotBeOverwrittenByAnotherAttempt() throws Exception {
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(1);
        config.setMaxGlobalHistory(1);
        QuotaService quota = mock(QuotaService.class);
        PdfParseService parser = mock(PdfParseService.class);
        when(parser.getTotalPages(any(Path.class))).thenReturn(1);
        doThrow(new IllegalStateException("ledger unavailable")).when(quota).refund(eq(92L), anyString());
        AuthUser member = new AuthUser(2, "member", "USER", 6, true);
        TranslationService service = new TranslationService(parser, mock(BabelDocService.class), config, new ObjectMapper(), quota);
        service.initialize();
        String id;
        try {
            TranslationSession failed = service.createSessionPreview(
                    "previous.pdf", new ByteArrayInputStream("pdf".getBytes()), member.id());
            id = failed.getTaskId();
            failed.setCreditTransactionId(92L);
            failed.setRefundPending(true);
            failed.setStatus("error");
            failed.setCreatedAt(1L);
            new ObjectMapper().writeValue(failed.getMetadataPath().toFile(), failed);
            TranslationSession newer = service.createSessionPreview(
                    "next.pdf", new ByteArrayInputStream("pdf".getBytes()), member.id());
            newer.setStatus("completed");
            service.cleanupHistory();
            assertSame(failed, service.getSession(id));
            assertTrue(Files.isRegularFile(failed.getMetadataPath()));
            assertThrows(IllegalStateException.class, () -> service.startTranslation(id, 1, 1, "auto", 4, member));
            assertEquals(92L, failed.getCreditTransactionId());
            assertTrue(failed.isRefundPending());
            verify(quota, never()).spend(anyLong(), anyInt(), anyString(), anyString(), anyString());
        } finally {
            service.shutdown();
        }
        QuotaService restored = mock(QuotaService.class);
        TranslationService reboot = new TranslationService(parser, mock(BabelDocService.class), config, new ObjectMapper(), restored);
        reboot.initialize();
        try {
            verify(restored).refund(eq(92L), anyString());
            assertTrue(reboot.getSession(id).isCreditRefunded());
            assertFalse(reboot.getSession(id).isRefundPending());
        } finally {
            reboot.shutdown();
        }
    }

    @Test
    void queuesTranslationAndKeepsRecentResultFilesOnDisk() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(5);
        config.setQueueCapacity(2);
        config.setMaxQps(4);

        when(pdfParseService.getTotalPages(any(Path.class))).thenReturn(3);
        when(babelDocService.translatePdf(any(Path.class), any(Path.class), anyString(),
                anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenAnswer(invocation -> {
                    Path resultDir = invocation.getArgument(1);
                    Path translated = resultDir.resolve("translated.pdf");
                    Path bilingual = resultDir.resolve("bilingual.pdf");
                    Files.writeString(translated, "translated");
                    Files.writeString(bilingual, "bilingual");
                    // One paragraph kept its source text: delivered with a warning.
                    return new BabelDocService.TranslationResult(translated, bilingual,
                            new BabelDocService.ParagraphStats(60, 1, Map.of(2, 1)));
                });

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        service.initialize();
        String taskId = null;
        try {
            TranslationSession session = service.createSessionPreview(
                    "paper.pdf", new ByteArrayInputStream("pdf".getBytes()));
            taskId = session.getTaskId();
            assertTrue(Files.isRegularFile(session.getInputPdfPath()));

            service.startTranslation(session.getTaskId(), 1, 3, "auto", 4);
            awaitStatus(service, session.getTaskId(), "completed");

            TranslationSession completed = service.getSession(session.getTaskId());
            assertTrue(Files.isRegularFile(completed.getTranslatedPdfPath()));
            assertTrue(Files.isRegularFile(completed.getBilingualPdfPath()));
            assertEquals("第 2 页有 1 段翻译失败，已保留原文", completed.getKeptSourceWarning());
            assertEquals("paper-翻译版.pdf", service.buildPdfDownloadFileName(session.getTaskId(), "translated"));
            assertEquals("paper-双语对照版.pdf", service.buildPdfDownloadFileName(session.getTaskId(), "bilingual"));
            assertEquals("paper-翻译结果.txt", service.buildTextDownloadFileName(session.getTaskId()));
            assertEquals(session.getTaskId(), service.getRecentSessions().get(0).getTaskId());

            service.createSessionPreview("not-submitted.pdf", new ByteArrayInputStream("pdf".getBytes()));
            assertEquals(1, service.getRecentSessions().size());
            assertEquals(session.getTaskId(), service.getRecentSessions().get(0).getTaskId());
        } finally {
            service.shutdown();
        }

        TranslationService restoredService = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        restoredService.initialize();
        try {
            assertNotNull(taskId);
            assertEquals(taskId, restoredService.getRecentSessions().get(0).getTaskId());
            assertEquals("completed", restoredService.getSession(taskId).getStatus());
            assertEquals("第 2 页有 1 段翻译失败，已保留原文", restoredService.getSession(taskId).getKeptSourceWarning());
        } finally {
            restoredService.shutdown();
        }
    }

    @Test
    void resumesQueuedTaskFromDiskAfterRestart() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(5);
        config.setQueueCapacity(2);
        config.setMaxQps(4);

        Path taskDir = Files.createDirectories(tempDir.resolve("resume01"));
        Files.writeString(taskDir.resolve("input.pdf"), "pdf");
        TranslationSession queued = new TranslationSession("resume01", "paper.pdf", taskDir);
        queued.setTotalPages(3);
        queued.setPageRange(1, 2);
        queued.setStatus("queued");
        new ObjectMapper().writerWithDefaultPrettyPrinter()
                .writeValue(taskDir.resolve("task.json").toFile(), queued);

        when(babelDocService.translatePdf(any(Path.class), any(Path.class), anyString(),
                anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenAnswer(invocation -> {
                    Path resultDir = invocation.getArgument(1);
                    Path translated = resultDir.resolve("translated.pdf");
                    Path bilingual = resultDir.resolve("bilingual.pdf");
                    Files.writeString(translated, "translated");
                    Files.writeString(bilingual, "bilingual");
                    return new BabelDocService.TranslationResult(translated, bilingual);
                });

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        service.initialize();
        try {
            awaitStatus(service, "resume01", "completed");
            verify(babelDocService).translatePdf(
                    eq(queued.getInputPdfPath()), eq(taskDir), eq("paper.pdf"), eq(1), eq(2), eq("auto"), eq(4), any());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void creatingTranslationHydratesChargeAndResumesAfterRestart() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        QuotaService quotaService = mock(QuotaService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setQueueCapacity(2);
        Path taskDir = Files.createDirectories(tempDir.resolve("creating01"));
        Files.writeString(taskDir.resolve("input.pdf"), "pdf");
        TranslationSession creating = new TranslationSession("creating01", "paper.pdf", taskDir);
        creating.setTotalPages(2);
        creating.setPageRange(1, 2);
        creating.setStatus("creating");
        creating.setProgressStage("creating");
        creating.setQuotaRequired(true);
        creating.setCreationReady(true);
        new ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(creating.getMetadataPath().toFile(), creating);
        when(quotaService.findSpendTransactionId("creating01")).thenReturn(99L);
        when(babelDocService.translatePdf(any(), any(), anyString(), anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenAnswer(invocation -> {
                    Path resultDir = invocation.getArgument(1);
                    Path translated = resultDir.resolve("translated.pdf");
                    Path bilingual = resultDir.resolve("bilingual.pdf");
                    Files.writeString(translated, "translated");
                    Files.writeString(bilingual, "bilingual");
                    return new BabelDocService.TranslationResult(translated, bilingual);
                });

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper(), quotaService);
        service.initialize();
        try {
            awaitStatus(service, "creating01", "completed");
            assertEquals(99L, service.getSession("creating01").getCreditTransactionId());
            verify(quotaService, never()).refund(eq(99L), anyString());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void restartAfterRetryOnlyAcceptsANewChargeForTheSameTask() throws Exception {
        QuotaService quota = mock(QuotaService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        ObjectMapper mapper = new ObjectMapper();
        for (String id : java.util.List.of("before-spend", "after-spend")) {
            TranslationSession session = new TranslationSession(id, "paper.pdf", Files.createDirectory(tempDir.resolve(id)));
            session.setCreditTransactionId(71L);
            session.setCreditRefunded(true);
            session.setCreationReady(true);
            session.setQuotaRequired(true);
            session.setStatus("creating");
            session.setPageRange(1, 1);
            session.setTotalPages(1);
            Files.writeString(session.getInputPdfPath(), "pdf");
            mapper.writeValue(session.getMetadataPath().toFile(), session);
        }
        when(quota.findSpendTransactionId("before-spend")).thenReturn(71L);
        when(quota.findSpendTransactionId("after-spend")).thenReturn(72L);
        BabelDocService babel = mock(BabelDocService.class);
        when(babel.translatePdf(any(), any(), anyString(), anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenThrow(new IllegalStateException("provider unavailable"));
        TranslationService service = new TranslationService(mock(PdfParseService.class), babel, config, mapper, quota);
        service.initialize();
        try {
            awaitStatus(service, "after-spend", "error");
            assertEquals("preview", service.getSession("before-spend").getStatus());
            assertTrue(service.getSession("before-spend").isCreditRefunded());
            assertEquals(72L, service.getSession("after-spend").getCreditTransactionId());
            verify(quota, never()).refund(eq(71L), anyString());
            verify(quota).refund(eq(72L), anyString());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void refundsChargedRecoveredTaskWhenItsOriginalFileIsMissing() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        QuotaService quotaService = mock(QuotaService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setQueueCapacity(2);

        Path taskDir = Files.createDirectories(tempDir.resolve("missing-input"));
        TranslationSession queued = new TranslationSession("missing-input", "paper.pdf", taskDir);
        queued.setTotalPages(2);
        queued.setPageRange(1, 2);
        queued.setStatus("queued");
        queued.setQuotaRequired(true);
        queued.setCreditTransactionId(73L);
        new ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(queued.getMetadataPath().toFile(), queued);

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper(), quotaService);
        service.initialize();
        try {
            TranslationSession recovered = service.getSession("missing-input");
            assertEquals("error", recovered.getStatus());
            assertTrue(recovered.isCreditRefunded());
            verify(quotaService).refund(73L, "翻译恢复失败自动退回额度");
        } finally {
            service.shutdown();
        }
    }

    @Test
    void downgradesAcceleratedTranslationOnceWhenResourcePressureIsDetected() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(5);
        config.setQueueCapacity(2);
        config.setMaxQps(4);
        config.setStableQps(2);

        when(pdfParseService.getTotalPages(any(Path.class))).thenReturn(3);
        when(babelDocService.translatePdf(any(Path.class), any(Path.class), anyString(),
                anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenAnswer(invocation -> {
                    int qps = invocation.getArgument(6);
                    if (qps == 4) {
                        throw new BabelDocService.ResourcePressureException("检测到服务器内存压力");
                    }
                    Path resultDir = invocation.getArgument(1);
                    Path translated = resultDir.resolve("translated.pdf");
                    Path bilingual = resultDir.resolve("bilingual.pdf");
                    Files.writeString(translated, "translated");
                    Files.writeString(bilingual, "bilingual");
                    return new BabelDocService.TranslationResult(translated, bilingual);
                });

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        service.initialize();
        try {
            TranslationSession session = service.createSessionPreview(
                    "paper.pdf", new ByteArrayInputStream("pdf".getBytes()));
            service.startTranslation(session.getTaskId(), 1, 3, "auto", 4);
            awaitStatus(service, session.getTaskId(), "completed");

            TranslationSession completed = service.getSession(session.getTaskId());
            assertEquals(4, completed.getRequestedQps());
            assertEquals(2, completed.getQps());
            assertTrue(completed.isResourceDowngraded());
            assertEquals(1, completed.getResourceDowngradeCount());
            verify(babelDocService).translatePdf(
                    any(Path.class), any(Path.class), eq("paper.pdf"), eq(1), eq(3), eq("auto"), eq(4), any());
            verify(babelDocService).translatePdf(
                    any(Path.class), any(Path.class), eq("paper.pdf"), eq(1), eq(3), eq("auto"), eq(2), any());
            verify(babelDocService).awaitResourceRecovery();
        } finally {
            service.shutdown();
        }
    }

    @Test
    void fallsBackToSinglePageBatchesWhenStableQpsStillHitsResourcePressure() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(5);
        config.setQueueCapacity(2);
        config.setMaxQps(4);
        config.setStableQps(2);

        when(pdfParseService.getTotalPages(any(Path.class))).thenReturn(3);
        when(babelDocService.translatePdf(any(Path.class), any(Path.class), anyString(),
                anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenThrow(new BabelDocService.ResourcePressureException("内存压力", 4))
                .thenThrow(new BabelDocService.ResourcePressureException("内存压力", 2));
        when(babelDocService.translatePdf(any(Path.class), any(Path.class), anyString(),
                anyInt(), anyInt(), anyString(), anyInt(), anyInt(), anyInt(), any()))
                .thenAnswer(invocation -> {
                    Path resultDir = invocation.getArgument(1);
                    Path translated = resultDir.resolve("translated.pdf");
                    Path bilingual = resultDir.resolve("bilingual.pdf");
                    Files.writeString(translated, "translated");
                    Files.writeString(bilingual, "bilingual");
                    return new BabelDocService.TranslationResult(translated, bilingual);
                });

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        service.initialize();
        try {
            TranslationSession session = service.createSessionPreview(
                    "paper.pdf", new ByteArrayInputStream("pdf".getBytes()));
            service.startTranslation(session.getTaskId(), 1, 3, "auto", 4);
            awaitStatus(service, session.getTaskId(), "completed");

            TranslationSession completed = service.getSession(session.getTaskId());
            assertTrue(completed.isSinglePageFallback());
            assertEquals(2, completed.getQps());
            assertEquals(2, completed.getResourceDowngradeCount());
            verify(babelDocService).translatePdf(
                    any(Path.class), any(Path.class), eq("paper.pdf"), eq(1), eq(3), eq("auto"),
                    eq(2), eq(2), eq(1), any());
            verify(babelDocService, times(2)).awaitResourceRecovery();
        } finally {
            service.shutdown();
        }
    }

    @Test
    void keepsWarningButAllowsTranslationWhenPdfTextLayerLooksCorrupt() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setMaxHistory(5);
        config.setQueueCapacity(2);
        config.setMaxQps(4);

        when(pdfParseService.getTotalPages(any(Path.class))).thenReturn(3);
        when(pdfParseService.analyzeTextQuality(any(Path.class)))
                .thenReturn(new PdfParseService.PdfTextQuality(true, "PDF 文本层疑似乱码"));
        when(babelDocService.translatePdf(any(Path.class), any(Path.class), anyString(),
                anyInt(), anyInt(), anyString(), anyInt(), any()))
                .thenAnswer(invocation -> {
                    Path resultDir = invocation.getArgument(1);
                    Path translated = resultDir.resolve("translated.pdf");
                    Path bilingual = resultDir.resolve("bilingual.pdf");
                    Files.writeString(translated, "translated");
                    Files.writeString(bilingual, "bilingual");
                    return new BabelDocService.TranslationResult(translated, bilingual);
                });

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper());
        service.initialize();
        try {
            TranslationSession session = service.createSessionPreview(
                    "bad.pdf", new ByteArrayInputStream("pdf".getBytes()));
            assertTrue(session.isTextQualitySuspicious());
            assertEquals("PDF 文本层疑似乱码", session.getTextQualityWarning());

            service.startTranslation(session.getTaskId(), 1, 3, "auto", 4);
            awaitStatus(service, session.getTaskId(), "completed");
            verify(babelDocService).translatePdf(
                    any(Path.class), any(Path.class), eq("bad.pdf"), eq(1), eq(3), eq("auto"), eq(4), any());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void queuesImageTranslationAsOnePageAndKeepsImageResults() throws Exception {
        PdfParseService pdfParseService = mock(PdfParseService.class);
        BabelDocService babelDocService = mock(BabelDocService.class);
        ImageTranslationService imageTranslationService = mock(ImageTranslationService.class);
        TranslationConfig config = new TranslationConfig();
        config.setStorageDir(tempDir.toString());
        config.setQueueCapacity(2);

        when(imageTranslationService.inspect(any(Path.class)))
                .thenReturn(new TranslationFileSupport.ImageInfo(100, 80));
        doAnswer(invocation -> {
            Path resultDir = invocation.getArgument(1);
            Files.writeString(resultDir.resolve("translated.txt"), "你好");
            Files.write(resultDir.resolve("translated.png"), new byte[]{1});
            Files.write(resultDir.resolve("bilingual.png"), new byte[]{2});
            Files.write(resultDir.resolve("translated.pdf"), new byte[]{3});
            Files.write(resultDir.resolve("bilingual.pdf"), new byte[]{4});
            return null;
        }).when(imageTranslationService).translateImage(any(Path.class), any(Path.class), anyString(), anyString(), any());

        TranslationService service = new TranslationService(
                pdfParseService, babelDocService, config, new ObjectMapper(), null, imageTranslationService);
        service.initialize();
        try {
            BufferedImage image = new BufferedImage(20, 20, BufferedImage.TYPE_INT_RGB);
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            ImageIO.write(image, "png", bytes);
            TranslationSession session = service.createSessionPreview(
                    "poster.png", "image/png", new ByteArrayInputStream(bytes.toByteArray()), 0);

            assertEquals("image", session.getInputKind());
            assertEquals(1, session.getTotalPages());
            assertTrue(Files.isRegularFile(session.getInputImagePath()));

            service.startTranslation(session.getTaskId(), 1, 1, "auto", 4);
            awaitStatus(service, session.getTaskId(), "completed");

            assertEquals("poster-翻译版.png", service.buildImageDownloadFileName(session.getTaskId(), "translated"));
            assertEquals("你好", service.buildDownloadContent(session.getTaskId()));
            verify(imageTranslationService).translateImage(
                    eq(session.getInputImagePath()), eq(session.getTaskDir()), eq("poster.png"), eq("auto"), any());
            verifyNoInteractions(babelDocService);
        } finally {
            service.shutdown();
        }
    }

    private void awaitStatus(TranslationService service, String taskId, String expected) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(3).toNanos();
        while (System.nanoTime() < deadline) {
            if (expected.equals(service.getSession(taskId).getStatus())) return;
            Thread.sleep(20);
        }
        fail("任务未进入状态: " + expected);
    }
}
