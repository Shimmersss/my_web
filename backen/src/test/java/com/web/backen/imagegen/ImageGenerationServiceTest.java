package com.web.backen.imagegen;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import com.web.backen.auth.QuotaService;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.config.ImageGenerationConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ImageGenerationServiceTest {
    @TempDir Path temp;
    private ImageGenerationService service;

    @AfterEach void close() { if (service != null) service.shutdown(); }

    @Test
    void completesOneRootTaskAndCreatesPreview() throws Exception {
        OpenAiImageClient client = mock(OpenAiImageClient.class);
        when(client.generate(anyString(), eq("1024x1024"), eq("medium"))).thenReturn(validPng());
        service = service(client, mock(QuotaService.class));

        ImageGenerationSession session = service.create("安静的森林", "GENERATE", "1024x1024", "medium",
                null, null, new AuthUser(1, "root", "ROOT", 0, true));
        awaitTerminal(session);

        assertEquals("completed", session.getStatus());
        assertTrue(java.nio.file.Files.isRegularFile(session.getResultPath()));
        assertTrue(java.nio.file.Files.isRegularFile(session.getPreviewPath()));
        assertEquals(1, service.recent(new AuthUser(1, "root", "ROOT", 0, true)).size());
    }

    @Test
    void failedPaidTaskIsRefundedAndProviderDetailIsHidden() throws Exception {
        OpenAiImageClient client = mock(OpenAiImageClient.class);
        when(client.generate(anyString(), anyString(), anyString())).thenThrow(new IllegalStateException("secret upstream body /tmp/private"));
        QuotaService quota = mock(QuotaService.class);
        when(quota.imageCredit("high")).thenReturn(8);
        when(quota.spend(eq(7L), eq(8), eq("IMAGE_GENERATION"), anyString(), anyString())).thenReturn(42L);
        service = service(client, quota);

        ImageGenerationSession session = service.create("测试", "GENERATE", "1024x1024", "high",
                null, null, new AuthUser(7, "user", "USER", 20, true));
        awaitTerminal(session);

        assertEquals("failed", session.getStatus());
        assertEquals("生图失败，请稍后重试", session.getErrorMessage());
        assertFalse(session.getErrorMessage().contains("secret"));
        verify(quota).refund(42L, "生图任务未完成退款");
    }

    @Test
    void safetyRejectionTellsTheUserToChangeThePromptAndRefunds() throws Exception {
        OpenAiImageClient client = mock(OpenAiImageClient.class);
        when(client.generate(anyString(), anyString(), anyString()))
                .thenThrow(new OpenAiImageClient.ImageProviderException("Images API HTTP 400: rejected", true));
        QuotaService quota = mock(QuotaService.class);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(quota.spend(eq(7L), eq(4), eq("IMAGE_GENERATION"), anyString(), anyString())).thenReturn(43L);
        service = service(client, quota);

        ImageGenerationSession session = service.create("测试", "GENERATE", "1024x1024", "medium",
                null, null, new AuthUser(7, "user", "USER", 20, true));
        awaitTerminal(session);

        assertEquals("failed", session.getStatus());
        assertEquals("内容被 OpenAI 安全系统拒绝，请修改提示词或参考图后重试", session.getErrorMessage());
        verify(quota).refund(43L, "生图任务未完成退款");
    }

    @Test
    void pendingRefundCannotBeDeletedAndBecomesRemovableAfterReconciliation() throws Exception {
        AuthUser user = new AuthUser(7, "member", "USER", 20, true);
        ImageGenerationSession record = new ImageGenerationSession("recover", "海岸", Files.createDirectory(temp.resolve("recover")));
        record.setUserId(user.id());
        record.setStatus("failed");
        record.setCreditTransactionId(99L);
        record.setRefundPending(true);
        ObjectMapper json = new ObjectMapper();
        json.writeValue(record.getMetadataPath().toFile(), record);
        ImageGenerationConfig config = new ImageGenerationConfig();
        config.setStorageDir(temp.toString());
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        when(runtime.imageMaxHistory()).thenReturn(5);
        when(runtime.imageMaxGlobalHistory()).thenReturn(20);
        QuotaService quota = mock(QuotaService.class);
        doThrow(new IllegalStateException("ledger unavailable")).doNothing().when(quota).refund(eq(99L), anyString());
        service = new ImageGenerationService(config, mock(OpenAiImageClient.class), json, quota, runtime);
        service.initialize();
        assertThrows(IllegalStateException.class, () -> service.delete("recover", user));
        assertTrue(Files.isRegularFile(record.getMetadataPath()));
        var summary = service.summary(service.requireOwned("recover", user));
        assertEquals(true, summary.get("refundPending"));
        assertFalse(summary.containsKey("refundError"));
        service.shutdown();
        service = new ImageGenerationService(config, mock(OpenAiImageClient.class), json, quota, runtime);
        service.initialize();
        assertTrue(service.requireOwned("recover", user).isCreditRefunded());
        service.delete("recover", user);
        assertFalse(Files.exists(record.getTaskDir()));
        verify(quota, times(2)).refund(eq(99L), anyString());
    }

    @Test
    void failurePersistingAChargeKeepsAnUnsettledRecordForRecovery() throws Exception {
        AuthUser member = new AuthUser(7, "member", "USER", 20, true);
        ImageGenerationConfig config = new ImageGenerationConfig();
        config.setStorageDir(temp.toString());
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        when(runtime.imageGenerationKey()).thenReturn("configured");
        when(runtime.imageMaxHistory()).thenReturn(5);
        when(runtime.imageMaxGlobalHistory()).thenReturn(20);
        QuotaService quota = mock(QuotaService.class);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(quota.spend(eq(7L), eq(4), anyString(), anyString(), anyString())).thenReturn(22L);
        doThrow(new IllegalStateException("ledger unavailable")).doNothing().when(quota).refund(eq(22L), anyString());
        ObjectMapper flaky = spy(new ObjectMapper());
        doCallRealMethod().doThrow(new java.io.IOException("interrupted metadata write")).doCallRealMethod()
                .when(flaky).writeValue(any(java.io.File.class), any(ImageGenerationSession.class));
        OpenAiImageClient client = mock(OpenAiImageClient.class);
        service = new ImageGenerationService(config, client, flaky, quota, runtime);
        service.initialize();
        assertThrows(java.io.IOException.class,
                () -> service.create("海岸", "GENERATE", "1024x1024", "medium", null, null, member));
        ImageGenerationSession task = service.recent(member).get(0);
        assertTrue(task.isRefundPending());
        assertTrue(Files.isRegularFile(task.getMetadataPath()));
        service.shutdown();
        service = new ImageGenerationService(config, client, new ObjectMapper(), quota, runtime);
        service.initialize();
        assertTrue(service.requireOwned(task.getTaskId(), member).isCreditRefunded());
        assertEquals("failed", service.get(task.getTaskId()).getStatus());
        verifyNoInteractions(client);
    }

    @Test
    void cancelledOutputCannotBePublishedEvenWhenProviderIgnoresInterrupt() throws Exception {
        OpenAiImageClient client = mock(OpenAiImageClient.class);
        CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1);
        byte[] png = validPng();
        when(client.generate(anyString(), anyString(), anyString())).thenAnswer(call -> {
            started.countDown();
            try { release.await(3, TimeUnit.SECONDS); } catch (InterruptedException ignored) { /* provider still returns */ }
            return png;
        });
        QuotaService quota = mock(QuotaService.class);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(quota.spend(eq(7L), eq(4), anyString(), anyString(), anyString())).thenReturn(22L, 23L);
        service = service(client, quota);
        AuthUser member = new AuthUser(7, "member", "USER", 20, true);
        ImageGenerationSession cancelled = service.create("海岸", "GENERATE", "1024x1024", "medium", null, null, member);
        try {
            assertTrue(started.await(3, TimeUnit.SECONDS));
            service.cancel(cancelled.getTaskId(), member);
        } finally {
            release.countDown();
        }
        // A second job on the same single worker is a barrier for the cancelled call.
        ImageGenerationSession next = service.create("海浪", "GENERATE", "1024x1024", "medium", null, null, member);
        awaitTerminal(next);
        assertEquals("completed", next.getStatus());
        assertEquals("cancelled", cancelled.getStatus());
        assertFalse(Files.exists(cancelled.getResultPath()));
        assertFalse(Files.exists(cancelled.getPreviewPath()));
        verify(quota).refund(eq(22L), anyString());
    }

    @Test
    void rejectsInvalidReferenceAndCrossUserHistoryAccess() throws Exception {
        service = service(mock(OpenAiImageClient.class), mock(QuotaService.class));
        AuthUser root = new AuthUser(1, "root", "ROOT", 0, true);
        MockMultipartFile invalid = new MockMultipartFile("referenceFile", "bad.gif", "image/gif", "GIF89a".getBytes());
        assertThrows(IllegalArgumentException.class,
                () -> service.create("编辑", "EDIT", "1024x1024", "medium", null, invalid, root));

        OpenAiImageClient client = mock(OpenAiImageClient.class);
        when(client.generate(anyString(), anyString(), anyString())).thenReturn(validPng());
        service.shutdown(); service = service(client, mock(QuotaService.class));
        ImageGenerationSession session = service.create("测试归属", "GENERATE", "1024x1024", "medium", null, null, root);
        assertThrows(AuthException.class, () -> service.requireOwned(session.getTaskId(), new AuthUser(2, "other", "USER", 0, true)));
        assertDoesNotThrow(() -> service.requireReadable(session.getTaskId(), new AuthUser(3, "root-auditor", "ROOT", 0, true)));
        awaitTerminal(session);
    }

    @Test
    void rootCanAuditEveryRecentTaskWithoutGainingMutationOwnership() throws Exception {
        OpenAiImageClient client = mock(OpenAiImageClient.class);
        when(client.generate(anyString(), anyString(), anyString())).thenReturn(validPng());
        service = service(client, mock(QuotaService.class));
        AuthUser root = new AuthUser(1, "root", "ROOT", 0, true);
        AuthUser member = new AuthUser(2, "member", "USER", 0, true);
        ImageGenerationSession own = service.create("root work", "GENERATE", "1024x1024", "medium", null, null, root);
        ImageGenerationSession other = service.create("member work", "GENERATE", "1024x1024", "medium", null, null, member);

        awaitTerminal(own); awaitTerminal(other);

        assertEquals(2, service.recent(root).size());
        assertDoesNotThrow(() -> service.requireReadable(other.getTaskId(), root));
        assertThrows(AuthException.class, () -> service.requireOwned(other.getTaskId(), root));
    }

    @Test
    void insufficientBalanceDoesNotLeaveAQueuedTask() throws Exception {
        QuotaService quota = mock(QuotaService.class);
        when(quota.imageCredit("medium")).thenReturn(4);
        when(quota.spend(eq(9L), eq(4), anyString(), anyString(), anyString()))
                .thenThrow(new AuthException(402, "额度不足"));
        service = service(mock(OpenAiImageClient.class), quota);
        AuthUser user = new AuthUser(9, "poor", "USER", 0, true);

        AuthException error = assertThrows(AuthException.class,
                () -> service.create("测试", "GENERATE", "1024x1024", "medium", null, null, user));

        assertEquals(402, error.getStatus());
        assertTrue(service.recent(user).isEmpty());
    }

    private ImageGenerationService service(OpenAiImageClient client, QuotaService quota) throws Exception {
        ImageGenerationConfig config = new ImageGenerationConfig(); config.setStorageDir(temp.resolve(java.util.UUID.randomUUID().toString()).toString());
        RuntimeConfigService runtime = mock(RuntimeConfigService.class);
        when(runtime.imageGenerationKey()).thenReturn("configured"); when(runtime.imageMaxHistory()).thenReturn(5); when(runtime.imageMaxGlobalHistory()).thenReturn(20);
        ImageGenerationService result = new ImageGenerationService(config, client, new ObjectMapper(), quota, runtime); result.initialize(); return result;
    }
    private void awaitTerminal(ImageGenerationSession session) throws InterruptedException {
        for (int i = 0; i < 100 && !java.util.Set.of("completed", "failed").contains(session.getStatus()); i++) Thread.sleep(10);
        assertTrue(java.util.Set.of("completed", "failed").contains(session.getStatus()), "task did not finish");
    }
    private byte[] validPng() throws Exception {
        BufferedImage image = new BufferedImage(32, 32, BufferedImage.TYPE_INT_RGB); ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out); return out.toByteArray();
    }
}
