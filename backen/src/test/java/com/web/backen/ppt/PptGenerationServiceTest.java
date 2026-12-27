package com.web.backen.ppt;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.AuthUser;
import com.web.backen.auth.QuotaService;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.config.PptGenerationConfig;
import com.web.backen.translate.LlmService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.FutureTask;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PptGenerationServiceTest {
    private static final byte[] PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=");

    @TempDir
    Path tempDir;

    @Test
    void catalogKeepsDistinctSearchableDesignsAndFormatBoundaries() throws Exception {
        PptGenerationService service = service(successfulRunner(), null);
        try {
            var catalog = service.templates();
            assertEquals(43, catalog.stream().map(t -> t.get("key")).distinct().count());
            var designs = catalog.stream().filter(t -> "pptd".equals(t.get("category"))).toList();
            assertEquals(30, designs.size());
            assertEquals(30, designs.stream().map(t -> t.get("palette")).distinct().count());
            assertEquals(30, designs.stream().map(t -> t.get("displayName")).distinct().count());
            assertTrue(designs.stream().anyMatch(t -> "pptd-navy-cyan-technology".equals(t.get("key"))));
            for (var item : designs) {
                assertEquals(List.of("pptx"), item.get("formats"));
                assertEquals("pptd-" + item.get("design"), item.get("key"));
                assertTrue(item.get("family") instanceof String family && !family.isBlank());
                assertTrue(item.get("palette") instanceof List<?> colors && colors.size() == 5
                        && colors.stream().allMatch(c -> c instanceof String s && s.matches("[0-9A-F]{6}")));
            }
            assertEquals(13, catalog.stream().filter(t -> List.of("html").equals(t.get("formats"))
                    && t.get("key").toString().startsWith("html-")).count());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void codexHtmlTaskPersistsRealPreviewResearchModeEngineAndAccessControl() throws Exception {
        PptGenerationService service = service(successfulRunner(), null);
        AuthUser owner = new AuthUser(7, "owner", "USER", 100, true);
        try {
            PptGenerationSession task = service.createTask(
                    "Agent deck", "html-reveal-night", 100, null, null,
                    owner, "create-1", "html", "off");
            awaitStatus(service, task.getTaskId(), "completed");

            PptGenerationSession completed = service.getSession(task.getTaskId());
            assertEquals("off", completed.getResearchMode());
            assertEquals("codex-html", completed.getEngine());
            assertTrue(completed.isQaValid());
            assertTrue(service.canAccess(completed, owner));
            assertFalse(service.canAccess(completed, new AuthUser(8, "other", "USER", 100, true)));
            assertEquals(completed.getTaskId(), service.getAuthorizedSession(completed.getTaskId(), completed.getAccessToken()).getTaskId());

            Map<String, Object> preview = service.preview(completed);
            assertEquals("html", preview.get("format"));
            assertEquals(1, ((java.util.List<?>) preview.get("slides")).size());
            assertTrue(Files.isRegularFile(service.previewImage(completed, "slide-1.png")));
            assertThrows(IllegalArgumentException.class, () -> service.previewImage(completed, "../metadata.json"));
        } finally {
            service.shutdown();
        }
    }

    @Test
    void htmlUsesFormatSpecificTemplateAndRejectsPptxUpload() throws Exception {
        PptGenerationService service = service(successfulRunner(), null);
        try {
            PptGenerationSession task = service.createTask(
                    "HTML deck", "", 100, null, null,
                    null, null, "html", "off");
            assertEquals("html-reveal-white", task.getTemplateKey());
            awaitStatus(service, task.getTaskId(), "completed");
            assertThrows(IllegalArgumentException.class, () -> service.createTask(
                    "HTML deck", "github-bjtu-blue", 100,
                    new MockMultipartFile("templateFile", "template.pptx",
                            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                            new byte[]{0x50, 0x4b, 0x03, 0x04}),
                    null, null, null, "html", "off"));
        } finally {
            service.shutdown();
        }
    }

    @Test
    void idempotentCreateAndNaturalLanguageRevisionKeepVersionChain() throws Exception {
        PptGenerationService service = service(successfulRunner(), null);
        AuthUser root = new AuthUser(1, "root", "ROOT", 0, true);
        try {
            PptGenerationSession first = service.createTask(
                    "First", "html-reveal-white", 100, null, null,
                    root, "same-request", "html", "auto", "strict", "Microsoft YaHei", "off", "expressive");
            PptGenerationSession duplicate = service.createTask(
                    "First", "html-reveal-white", 100, null, null,
                    root, "same-request", "html", "auto", "strict", "Microsoft YaHei", "off", "expressive");
            assertEquals(first.getTaskId(), duplicate.getTaskId());
            assertEquals("strict", first.getVisualMode());
            assertEquals("expressive", first.getMotionMode());
            awaitStatus(service, first.getTaskId(), "completed");

            assertThrows(IllegalArgumentException.class,
                    () -> service.createRevisionTask(first, " ", java.util.List.of(), root, "rev-empty"));
            PptGenerationSession revision = service.createRevisionTask(
                    first, "把结论页改成三项行动计划", java.util.List.of(), root, "rev-1");
            awaitStatus(service, revision.getTaskId(), "completed");
            assertEquals(first.getTaskId(), revision.getRevisionOfTaskId());
            assertEquals("把结论页改成三项行动计划", revision.getRevisionPrompt());
            assertEquals("strict", revision.getVisualMode());
            assertEquals("expressive", revision.getMotionMode());
            assertTrue(Files.isRegularFile(revision.getTaskDir().resolve("previous-agent-plan.json")));
            assertTrue(Files.isRegularFile(revision.getTaskDir().resolve("previous-sources.json")));
        } finally {
            service.shutdown();
        }
    }

    @Test
    void lostResponseReplaysAnAlreadyRefundedJobEvenAfterRestart() throws Exception {
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        QuotaService quota = mock(QuotaService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(42L);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doThrow(new IllegalStateException("not configured")).when(runner).run(any(), any(), any());
        PptGenerationService service = service(runner, quota);
        String first;
        try {
            var task = service.createTask("fast failure", null, 100, null, null, owner, "interrupted", "html");
            first = task.getTaskId();
            awaitStatus(service, first, "error");
            synchronized (task) { assertTrue(task.isCreditRefunded()); }
            assertEquals(first, service.createTask("fast failure", null, 100, null, null,
                    owner, "interrupted", "html").getTaskId());
        } finally {
            service.shutdown();
        }
        PptGenerationService restarted = service(runner, quota);
        try {
            var replay = restarted.createTask("fast failure", null, 100, null, null, owner, "interrupted", "html");
            assertEquals(first, replay.getTaskId());
            assertEquals("error", replay.getStatus());
            verify(quota, times(1)).spend(eq(9L), eq(10), eq("PPT"), anyString(), anyString());
            verify(quota, times(1)).refund(eq(42L), anyString());
            verify(runner, times(1)).run(any(), any(), any());
            var retry = restarted.createTask("fast failure", null, 100, null, null, owner, "new-attempt", "html");
            assertNotEquals(first, retry.getTaskId());
            awaitStatus(restarted, retry.getTaskId(), "error");
            synchronized (retry) { assertTrue(retry.isCreditRefunded()); }
        } finally {
            restarted.shutdown();
        }
    }

    @Test
    void failedRevisionReplaysOnceButDoesNotShareAnotherOwnersRequestKey() throws Exception {
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        AuthUser another = new AuthUser(8, "other", "USER", 100, true);
        PptAgentRunner runner = successfulRunner();
        PptGenerationService service = service(runner, null);
        try {
            var task = service.createTask("base", null, 100, null, null, owner, "base", "html");
            awaitStatus(service, task.getTaskId(), "completed");
            doThrow(new IllegalStateException("revision failed")).when(runner).run(any(), any(), any());
            var revision = service.createRevisionTask(task, "edit", List.of(), owner, "revision");
            awaitStatus(service, revision.getTaskId(), "error");
            assertSame(revision, service.createRevisionTask(task, "edit", List.of(), owner, "revision"));
            var separate = service.createTask("new", null, 100, null, null, another, "revision", "html");
            assertNotEquals(revision.getTaskId(), separate.getTaskId());
            awaitStatus(service, separate.getTaskId(), "error");
        } finally {
            service.shutdown();
        }
    }

    @Test
    void invalidOptionsDoNotStrandTheRequestKeyOrCreateAnEmptyFolder() throws Exception {
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        PptGenerationService service = service(successfulRunner(), null);
        try {
            assertThrows(IllegalArgumentException.class, () -> service.createTask("hello", null, 100, null, null,
                    owner, "corrected", "html", "unknown"));
            var valid = service.createTask("hello", null, 100, null, null, owner, "corrected", "html", "off");
            awaitStatus(service, valid.getTaskId(), "completed");
            try (var folders = Files.list(tempDir)) {
                assertEquals(1, folders.count());
            }
        } finally {
            service.shutdown();
        }
    }

    @Test
    void concurrentRequestNeverGetsAProvisionalJobWhilePaymentIsPending() throws Exception {
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        CountDownLatch spending = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        QuotaService quota = mock(QuotaService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenAnswer(call -> {
            spending.countDown();
            if (!release.await(4, TimeUnit.SECONDS)) throw new IllegalStateException("spend timeout");
            return 71L;
        });
        PptGenerationService service = service(successfulRunner(), quota);
        FutureTask<PptGenerationSession> create = new FutureTask<>(() ->
                service.createTask("hello", null, 100, null, null, owner, "overlap", "html"));
        Thread thread = new Thread(create);
        thread.start();
        try {
            assertTrue(spending.await(2, TimeUnit.SECONDS));
            assertThrows(IllegalStateException.class, () ->
                    service.createTask("hello", null, 100, null, null, owner, "overlap", "html"));
            release.countDown();
            var first = create.get(2, TimeUnit.SECONDS);
            assertSame(first, service.createTask("hello", null, 100, null, null, owner, "overlap", "html"));
            awaitStatus(service, first.getTaskId(), "completed");
            verify(quota, times(1)).spend(eq(9L), eq(10), eq("PPT"), anyString(), anyString());
        } finally {
            release.countDown();
            thread.join(3000);
            service.shutdown();
        }
    }

    @Test
    void failedUploadReleasesItsKeyAndExpiredHistoryDoesNotBlockANewSubmission() throws Exception {
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        PptGenerationService service = service(successfulRunner(), null, runtime);
        when(runtime.pptMaxHistory()).thenReturn(1);
        try {
            MockMultipartFile invalid = new MockMultipartFile("sourceFile", "broken.bin",
                    "application/octet-stream", new byte[] { 1 });
            assertThrows(IllegalArgumentException.class, () ->
                    service.createTask("bad", null, 100, null, invalid, owner, "released", "html"));
            var first = service.createTask("one", null, 100, null, null, owner, "released", "html");
            awaitStatus(service, first.getTaskId(), "completed");
            var next = service.createTask("two", null, 100, null, null, owner, "next", "html");
            awaitStatus(service, next.getTaskId(), "completed");
            service.cleanupHistory();
            assertNull(service.getSession(first.getTaskId()));
            assertSame(next, service.createTask("two", null, 100, null, null, owner, "next", "html"));
            var fresh = service.createTask("three", null, 100, null, null, owner, "released", "html");
            assertNotEquals(first.getTaskId(), fresh.getTaskId());
            awaitStatus(service, fresh.getTaskId(), "completed");
        } finally {
            service.shutdown();
        }
    }

    @Test
    void aPendingRefundBlocksResubmissionUntilRecoveryThenReplaysTheFailure() throws Exception {
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        QuotaService quota = mock(QuotaService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(91L);
        doThrow(new IllegalStateException("transient")).doNothing().when(quota).refund(eq(91L), anyString());
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doThrow(new IllegalStateException("unavailable")).when(runner).run(any(), any(), any());
        PptGenerationService first = service(runner, quota);
        String taskId;
        try {
            var submitted = first.createTask("one", null, 100, null, null, owner, "claim", "html");
            taskId = submitted.getTaskId();
            awaitStatus(first, taskId, "error");
            synchronized (submitted) { assertTrue(submitted.isRefundPending()); }
            assertThrows(IllegalStateException.class, () ->
                    first.createTask("one", null, 100, null, null, owner, "claim", "html"));
        } finally {
            first.shutdown();
        }
        PptGenerationService second = service(runner, quota);
        try {
            var replay = second.createTask("one", null, 100, null, null, owner, "claim", "html");
            assertEquals(taskId, replay.getTaskId());
            assertTrue(replay.isCreditRefunded());
            assertFalse(replay.isRefundPending());
            verify(quota, times(1)).spend(eq(9L), eq(10), eq("PPT"), eq(taskId), anyString());
            verify(quota, times(2)).refund(eq(91L), anyString());
        } finally {
            second.shutdown();
        }
    }

    @Test
    void agentFailureRefundsCreditsAndLeavesDiagnosticsState() throws Exception {
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doThrow(new IllegalStateException("visual QA failed")).when(runner).run(any(), any(), any());
        QuotaService quota = mock(QuotaService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(42L);
        PptGenerationService service = service(runner, quota);
        try {
            AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
            PptGenerationSession task = service.createTask(
                    "Fail", "html-reveal-black", 100, null, null,
                    owner, "fail-1", "html", "off");
            awaitStatus(service, task.getTaskId(), "error");
            assertTrue(service.getSession(task.getTaskId()).getErrorMessage().contains("visual QA failed"));
            verify(quota, timeout(1000)).refund(eq(42L), contains("失败"));
        } finally {
            service.shutdown();
        }
    }

    @Test
    void pptxAiImagesUseTheSamePerImageQuotaAndAreRefundedWithTheTask() throws Exception {
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doThrow(new IllegalStateException("generation failed")).when(runner).run(any(), any(), any());
        QuotaService quota = mock(QuotaService.class);
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(runtime.imageGenerationQuality()).thenReturn("medium");
        when(runtime.imageGenerationMaxImages()).thenReturn(3);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(91L);
        PptGenerationService service = service(runner, quota, runtime);
        try {
            AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
            PptGenerationSession task = service.createTask(
                    "Deck with generated visuals", "pptd-navy-cyan-technology", 100, null, null,
                    owner, "ppt-image-billing", "pptx", "off", "best_effort", "Microsoft YaHei", "prefer");

            assertEquals(3, task.getImageGenerationCount());
            assertEquals(12, task.getImageGenerationCreditCost());
            assertEquals(22, task.getCreditCost());
            verify(quota).spend(eq(owner.id()), eq(22), eq("PPT"), eq(task.getTaskId()),
                    contains("GPT Image 2 3 张，medium"));
            awaitStatus(service, task.getTaskId(), "error");
            verify(quota, timeout(1000)).refund(eq(91L), contains("失败"));
        } finally {
            service.shutdown();
        }
    }

    @Test
    void shutdownWaitsForTheLastMetadataWriteAfterInterruptingTheRunner() throws Exception {
        var running = new CountDownLatch(1);
        var interrupted = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(invocation -> {
            running.countDown();
            try {
                release.await(5, TimeUnit.SECONDS);
            } catch (InterruptedException stop) {
                interrupted.countDown();
                release.await(5, TimeUnit.SECONDS);
                throw stop;
            }
            throw new IllegalStateException("Runner was not interrupted");
        }).when(runner).run(any(), any(), any());
        PptGenerationService service = service(runner, null);
        FutureTask<Void> closing = new FutureTask<>(service::shutdown, null);
        try {
            var owner = new AuthUser(9, "owner", "USER", 100, true);
            var task = service.createTask("Stop", null, 100, null, null, owner, "shutdown-test", "html");
            assertTrue(running.await(4, TimeUnit.SECONDS));
            new Thread(closing, "ppt-shutdown-test").start();
            assertTrue(interrupted.await(4, TimeUnit.SECONDS));
            assertThrows(java.util.concurrent.TimeoutException.class, () -> closing.get(150, TimeUnit.MILLISECONDS));
            release.countDown();
            closing.get(4, TimeUnit.SECONDS);
            assertEquals("error", new ObjectMapper().readTree(task.getMetadataPath().toFile()).path("status").asText());
            assertFalse(Files.exists(task.getTaskDir().resolve("task.json.tmp")));
        } finally {
            release.countDown();
            service.shutdown();
        }
    }

    @Test
    void explicitPageAndImageCountsAreStoredAndUsedForTheSingleQuotaCharge() throws Exception {
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(invocation -> {
            writeAgentArtifacts(invocation.getArgument(0));
            return null;
        }).when(runner).run(any(), any(), any());
        QuotaService quota = mock(QuotaService.class);
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(runtime.imageGenerationQuality()).thenReturn("medium");
        when(runtime.imageGenerationMaxImages()).thenReturn(3);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(92L);
        PptGenerationService service = service(runner, quota, runtime);
        try {
            AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
            PptGenerationSession task = service.createTask(
                    "Deck", "pptd-navy-cyan-technology", 100, null, null,
                    owner, "ppt-explicit-controls", "pptx", "off", "best_effort", "Microsoft YaHei",
                    "prefer", "auto", 12, 2);

            assertEquals(12, task.getRequestedPageCount());
            assertEquals(2, task.getRequestedImageGenerationCount());
            assertEquals(2, task.getImageGenerationCount());
            assertEquals(8, task.getImageGenerationCreditCost());
            assertEquals(18, task.getCreditCost());
            verify(quota).spend(eq(owner.id()), eq(18), eq("PPT"), eq(task.getTaskId()),
                    contains("GPT Image 2 2 张，medium"));
            // The mock deliberately does not produce a real PPTX artifact. Let the
            // single worker finish before JUnit cleans its temporary task directory.
            awaitStatus(service, task.getTaskId(), "error");
        } finally {
            service.shutdown();
        }
    }

    @Test
    void explicitTenImageRequestUsesTheExpandedMaximumAndSingleQuotaCharge() throws Exception {
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doThrow(new IllegalStateException("generation failed")).when(runner).run(any(), any(), any());
        QuotaService quota = mock(QuotaService.class);
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(runtime.imageGenerationQuality()).thenReturn("medium");
        when(runtime.imageGenerationMaxImages()).thenReturn(10);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(93L);
        PptGenerationService service = service(runner, quota, runtime);
        try {
            AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
            PptGenerationSession task = service.createTask(
                    "Deck", "pptd-navy-cyan-technology", 100, null, null,
                    owner, "ppt-ten-images", "pptx", "off", "best_effort", "Microsoft YaHei",
                    "prefer", "auto", 0, 10);

            assertEquals(10, task.getRequestedImageGenerationCount());
            assertEquals(10, task.getImageGenerationCount());
            assertEquals(40, task.getImageGenerationCreditCost());
            assertEquals(50, task.getCreditCost());
            verify(quota).spend(eq(owner.id()), eq(50), eq("PPT"), eq(task.getTaskId()),
                    contains("GPT Image 2 10 张，medium"));
            awaitStatus(service, task.getTaskId(), "error");
        } finally {
            service.shutdown();
        }
    }

    @Test
    void visualQaWarningStillDeliversTheRenderedDeck() throws Exception {
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(invocation -> {
            PptGenerationSession session = invocation.getArgument(0);
            writeAgentArtifacts(session);
            Files.writeString(session.getTaskDir().resolve("quality-report.json"),
                    "{\"valid\":false,\"slideCount\":1,\"visualReview\":{\"valid\":false,\"issues\":[{\"slide\":1,\"severity\":\"error\",\"message\":\"clipped\"}]}}",
                    StandardCharsets.UTF_8);
            return null;
        }).when(runner).run(any(), any(), any());
        PptGenerationService service = service(runner, null);
        try {
            PptGenerationSession task = service.createTask(
                    "Deliver warning", "html-reveal-white", 100, null, null,
                    null, "warning-delivery", "html", "off");
            awaitStatus(service, task.getTaskId(), "completed");
            PptGenerationSession completed = service.getSession(task.getTaskId());
            assertFalse(completed.isQaValid());
            assertTrue(Files.isRegularFile(completed.getHtmlOutputPath()));
            assertFalse(service.preview(completed).get("qa").toString().isBlank());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void interruptedTaskIsRequeuedAndRecoversAfterServiceRestart() throws Exception {
        PptGenerationService first = service(successfulRunner(), null);
        PptGenerationSession task;
        try {
            task = first.createTask("Recover", "html-reveal-sky", 100,
                    null, null, null, null, "html", "off");
            awaitStatus(first, task.getTaskId(), "completed");
            task.setStatus("generating");
            task.setProgressStage("rendering");
            new ObjectMapper().writerWithDefaultPrettyPrinter()
                    .writeValue(task.getMetadataPath().toFile(), task);
        } finally {
            first.shutdown();
        }

        PptAgentRunner recoveredRunner = successfulRunner();
        PptGenerationService second = service(recoveredRunner, null);
        try {
            awaitStatus(second, task.getTaskId(), "completed");
            PptGenerationSession restored = second.getSession(task.getTaskId());
            assertNotNull(restored);
            assertEquals("completed", restored.getStatus());
            assertTrue(Files.isRegularFile(restored.getHtmlOutputPath()));
            verify(recoveredRunner, timeout(1000)).run(eq(restored), any(), any());
        } finally {
            second.shutdown();
        }
    }

    @Test
    void partialCreatingTaskFindsHiddenChargeAndRefundsInsteadOfRunning() throws Exception {
        Path taskDir = Files.createDirectories(tempDir.resolve("partial01"));
        PptGenerationSession creating = new PptGenerationSession("partial01", "Partial", taskDir);
        creating.setStatus("creating");
        creating.setProgressStage("creating");
        creating.setQuotaRequired(true);
        creating.setCreationReady(false);
        new ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(creating.getMetadataPath().toFile(), creating);
        QuotaService quota = mock(QuotaService.class);
        when(quota.findSpendTransactionId("partial01")).thenReturn(77L);

        PptGenerationService service = service(successfulRunner(), quota);
        try {
            assertEquals("error", service.getSession("partial01").getStatus());
            verify(quota).refund(eq(77L), contains("创建中断"));
        } finally {
            service.shutdown();
        }
    }

    @Test
    void readyCreatingTaskHydratesChargeAndResumes() throws Exception {
        Path taskDir = Files.createDirectories(tempDir.resolve("ready001"));
        PptGenerationSession creating = new PptGenerationSession("ready001", "Ready", taskDir);
        creating.setOutputFormat("html");
        creating.setTemplateKey("html-reveal-white");
        creating.setStatus("creating");
        creating.setProgressStage("creating");
        creating.setQuotaRequired(true);
        creating.setCreationReady(true);
        new ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(creating.getMetadataPath().toFile(), creating);
        QuotaService quota = mock(QuotaService.class);
        when(quota.findSpendTransactionId("ready001")).thenReturn(88L);

        PptGenerationService service = service(successfulRunner(), quota);
        try {
            awaitStatus(service, "ready001", "completed");
            assertEquals(88L, service.getSession("ready001").getCreditTransactionId());
            verify(quota, never()).refund(eq(88L), anyString());
        } finally {
            service.shutdown();
        }
    }

    @Test
    void restartResumesManualExportWithoutReauthoringOrSpendingCredits() throws Exception {
        Path dir = Files.createDirectories(tempDir.resolve("manual01"));
        PptGenerationSession task = new PptGenerationSession("manual01", "Manual", dir);
        task.setUserId(9);
        task.setStatus("generating");
        task.setProgressStage("rendering");
        task.setManualVersion(true);
        new ObjectMapper().writeValue(task.getMetadataPath().toFile(), task);
        QuotaService quota = mock(QuotaService.class);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doThrow(new IllegalStateException("interrupted before export")).when(runner).finalizePptdProject(any(), any());
        PptGenerationService service = service(runner, quota);
        try {
            awaitStatus(service, "manual01", "error");
            assertTrue(service.getSession("manual01").isManualVersion());
            verify(runner).finalizePptdProject(any(), any());
            verify(runner, never()).run(any(), any(), any());
            verifyNoInteractions(quota);
        } finally { service.shutdown(); }
    }

    @Test
    void restartReconcilesCancelledCreditsExactlyOnceAndKeepsTheOutcome() throws Exception {
        Path dir = Files.createDirectories(tempDir.resolve("cancel01"));
        PptGenerationSession task = new PptGenerationSession("cancel01", "Cancelled", dir);
        task.setUserId(9);
        task.setStatus("cancelled");
        task.setProgressStage("cancelled");
        task.setRefundPending(true);
        task.setCreditTransactionId(481L);
        new ObjectMapper().writeValue(task.getMetadataPath().toFile(), task);
        QuotaService quota = mock(QuotaService.class);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        for (int i = 0; i < 2; i++) {
            PptGenerationService service = service(runner, quota);
            try {
                PptGenerationSession recovered = service.getSession("cancel01");
                assertEquals("cancelled", recovered.getStatus());
                assertTrue(recovered.isCreditRefunded());
                assertFalse(recovered.isRefundPending());
            } finally { service.shutdown(); }
        }
        verify(quota, times(1)).refund(eq(481L), contains("取消"));
        verifyNoInteractions(runner);
    }

    @Test
    void cancellingAQueuedPresentationFreesCapacityWithoutTouchingTheRunningTask() throws Exception {
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(call -> {
            started.countDown();
            release.await(5, TimeUnit.SECONDS);
            throw new IllegalStateException("test interrupted");
        }).when(runner).run(any(), any(), any());
        PptGenerationService service = service(runner, null);
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        try {
            var current = service.createTask("Current", "html-reveal-black", 100, null, null, owner, "run", "html", "off");
            assertTrue(started.await(2, TimeUnit.SECONDS));
            var next = service.createTask("Next", "html-reveal-white", 100, null, null, owner, "next", "html", "off");
            service.cancel(next.getTaskId(), owner);
            assertEquals("cancelled", next.getStatus());
            verify(runner, never()).cancelActiveTask();
            var replacement = service.createTask("Replacement", "html-reveal-white", 100, null, null, owner, "later", "html", "off");
            assertEquals("queued", replacement.getStatus());
            service.cancel(replacement.getTaskId(), owner);
            service.cancel(current.getTaskId(), owner);
            assertEquals("cancelled", current.getStatus());
            verify(runner, times(1)).cancelActiveTask();
            verify(runner, times(1)).run(any(), any(), any());
        } finally {
            release.countDown();
            service.shutdown();
        }
    }

    @Test
    void lateAgentEventsCannotReplaceCancelledStageOrLosePendingCreditEvidence() throws Exception {
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch ended = new CountDownLatch(1);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(call -> {
            java.util.function.BiConsumer<String, Map<String, Object>> events = call.getArgument(2);
            started.countDown();
            try { release.await(3, TimeUnit.SECONDS); } catch (InterruptedException ignored) { /* emitting buffered events */ }
            events.accept("reviewing", Map.of("progress", 97));
            ended.countDown();
            throw new IllegalStateException("cancelled child process");
        }).when(runner).run(any(), any(), any());
        QuotaService quota = mock(QuotaService.class);
        when(quota.pptCreditPerTask()).thenReturn(10);
        when(quota.spend(anyLong(), anyInt(), anyString(), anyString(), anyString())).thenReturn(482L);
        doThrow(new IllegalStateException("database unavailable")).when(quota).refund(eq(482L), anyString());
        PptGenerationService service = service(runner, quota);
        AuthUser owner = new AuthUser(9, "owner", "USER", 100, true);
        try {
            var task = service.createTask("One", "html-reveal-black", 100, null, null, owner, "one", "html", "off");
            assertTrue(started.await(2, TimeUnit.SECONDS));
            service.cancel(task.getTaskId(), owner);
            release.countDown();
            assertTrue(ended.await(2, TimeUnit.SECONDS));
            var saved = new ObjectMapper().readValue(task.getMetadataPath().toFile(), PptGenerationSession.class);
            assertEquals("cancelled", saved.getStatus());
            assertEquals("cancelled", saved.getProgressStage());
            assertTrue(saved.isRefundPending());
            assertFalse(saved.isCreditRefunded());
            assertThrows(IllegalStateException.class, () -> service.cancel(task.getTaskId(), owner));
            verify(quota, times(1)).refund(eq(482L), anyString());
        } finally {
            release.countDown();
            service.shutdown();
        }
    }

    @Test
    void queueRemainsSingleWorkerAndBounded() throws Exception {
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(invocation -> {
            started.countDown();
            assertTrue(release.await(3, TimeUnit.SECONDS));
            writeAgentArtifacts(invocation.getArgument(0));
            return null;
        }).when(runner).run(any(), any(), any());
        PptGenerationService service = service(runner, null);
        try {
            PptGenerationSession one = service.createTask("one", "html-reveal-black", 100, null, null, null, null, "html", "off");
            assertTrue(started.await(1, TimeUnit.SECONDS));
            PptGenerationSession two = service.createTask("two", "html-reveal-black", 100, null, null, null, null, "html", "off");
            assertThrows(IllegalStateException.class,
                    () -> service.createTask("three", "html-reveal-black", 100, null, null, null, null, "html", "off"));
            release.countDown();
            awaitStatus(service, one.getTaskId(), "completed");
            awaitStatus(service, two.getTaskId(), "completed");
        } finally {
            release.countDown();
            service.shutdown();
        }
    }

    @Test
    void historyKeepsFivePerUserAndTwentyGlobally() throws Exception {
        PptGenerationService service = service(successfulRunner(), null);
        try {
            AuthUser root = new AuthUser(1, "root", "ROOT", 0, true);
            List<AuthUser> firstUsers = java.util.stream.IntStream.rangeClosed(1, 4)
                    .mapToObj(id -> id == 1 ? root : new AuthUser(id, "user" + id, "USER", 100, true))
                    .toList();
            for (AuthUser user : firstUsers) {
                for (int index = 0; index < 5; index++) {
                    PptGenerationSession task = service.createTask(
                            "history-" + user.id() + "-" + index, "html-reveal-white", 100,
                            null, null, user, null, "html", "off");
                    awaitStatus(service, task.getTaskId(), "completed");
                }
            }
            for (AuthUser user : firstUsers) {
                if (!user.isRoot()) assertEquals(5, service.getRecentSessions(user, null).size());
            }
            assertEquals(20, service.getRecentSessions(root, null).size());

            AuthUser fifth = new AuthUser(5, "user5", "USER", 100, true);
            for (int index = 0; index < 5; index++) {
                PptGenerationSession task = service.createTask(
                        "history-5-" + index, "html-reveal-white", 100,
                        null, null, fifth, null, "html", "off");
                awaitStatus(service, task.getTaskId(), "completed");
            }
            assertEquals(5, service.getRecentSessions(fifth, null).size());
            assertEquals(20, service.getRecentSessions(root, null).size());
        } finally {
            service.shutdown();
        }
    }

    private PptGenerationService service(PptAgentRunner runner, QuotaService quota) throws Exception {
        return service(runner, quota, null);
    }

    private PptGenerationService service(PptAgentRunner runner, QuotaService quota, RuntimeConfigService runtime) throws Exception {
        PptGenerationConfig config = new PptGenerationConfig();
        config.setStorageDir(tempDir.toString());
        config.setQueueCapacity(1);
        config.setMaxHistory(5);
        config.setMaxGlobalHistory(20);
        if (runtime != null) {
            when(runtime.pptMaxHistory()).thenReturn(5);
            when(runtime.pptMaxGlobalHistory()).thenReturn(20);
        }
        PptInputExtractor extractor = mock(PptInputExtractor.class);
        when(extractor.extractPaperText(any(), any(), any(), anyInt(), anyInt(), anyInt())).thenReturn("");
        PptGenerationService service = new PptGenerationService(
                config, extractor, mock(LlmService.class), new ObjectMapper(), quota, runner, runtime);
        service.initialize();
        return service;
    }

    private PptAgentRunner successfulRunner() throws Exception {
        PptAgentRunner runner = mock(PptAgentRunner.class);
        doAnswer(invocation -> {
            PptGenerationSession session = invocation.getArgument(0);
            writeAgentArtifacts(session);
            return null;
        }).when(runner).run(any(), any(), any());
        return runner;
    }

    private static void writeAgentArtifacts(PptGenerationSession session) throws Exception {
        Files.createDirectories(session.getPreviewDir());
        Files.writeString(session.getHtmlOutputPath(),
                "<!doctype html><html><head><meta charset=\"utf-8\"></head><body><div class=\"reveal\"><div class=\"slides\"><section>Agent output</section></div></div>"
                        + "x".repeat(300) + "</body></html>", StandardCharsets.UTF_8);
        Files.write(session.getPreviewDir().resolve("slide-1.png"), PNG);
        Files.writeString(session.getAgentPlanPath(),
                "{\"title\":\"Agent\",\"slides\":[{\"title\":\"Agent output\",\"sourceIds\":[]}]}",
                StandardCharsets.UTF_8);
        Files.writeString(session.getSourcesPath(), "{\"sources\":[],\"degraded\":false}", StandardCharsets.UTF_8);
        Files.writeString(session.getTaskDir().resolve("quality-report.json"),
                "{\"valid\":true,\"slideCount\":1,\"overflowSlides\":[],\"visualReview\":{\"valid\":true,\"issues\":[]}}",
                StandardCharsets.UTF_8);
        Files.writeString(session.getPreviewPath(),
                "{\"format\":\"html\",\"title\":\"Agent\",\"slides\":[{\"index\":1,\"title\":\"Agent output\",\"imageFile\":\"slide-1.png\",\"width\":1280,\"height\":720,\"sourceIds\":[]}],\"sources\":[],\"qa\":{\"valid\":true}}",
                StandardCharsets.UTF_8);
    }

    private static void awaitStatus(PptGenerationService service, String taskId, String expected) throws Exception {
        long deadline = System.nanoTime() + Duration.ofSeconds(3).toNanos();
        while (System.nanoTime() < deadline) {
            PptGenerationSession session = service.getSession(taskId);
            if (session != null && expected.equals(session.getStatus())) return;
            Thread.sleep(20);
        }
        fail("任务未进入状态: " + expected);
    }
}
