package com.web.backen.zotero;

import com.web.backen.auth.AuthService;
import com.web.backen.auth.RuntimeConfigService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.io.InputStream;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ZoteroControllerTest {
    private final ZoteroService service = mock(ZoteroService.class);
    private final ZoteroCache cache = mock(ZoteroCache.class);
    private final AuthService auth = mock(AuthService.class);
    private final RuntimeConfigService config = mock(RuntimeConfigService.class);
    private final ZoteroController controller = new ZoteroController(service, cache, auth, config);

    @AfterEach
    void resetRequest() { RequestContextHolder.resetRequestAttributes(); }

    @Test
    void oneSnapshotPerResponseAndUnchangedResponsesOmitThePayload() {
        var first = new ZoteroCache.Snapshot(List.of(Map.of("key", "FIRST001")), List.of(Map.of("key", "GROUP001")), 16, true);
        var second = new ZoteroCache.Snapshot(List.of(Map.of("key", "NEXT0002")), List.of(Map.of("key", "GROUP002")), 17, true);
        when(service.isConfigured()).thenReturn(true);
        when(cache.readSnapshot()).thenReturn(first, second);
        var reply = controller.snapshot(false, null);
        assertEquals(first.items(), reply.get("items"));
        assertEquals(first.collections(), reply.get("collections"));
        assertEquals(16L, reply.get("updatedAt"));
        verify(cache).readSnapshot();

        var newer = controller.snapshot(false, 16L);
        assertEquals(second.items(), newer.get("items"));
        assertEquals(second.collections(), newer.get("collections"));

        when(cache.getLastError()).thenReturn("同步失败");
        var unchanged = controller.snapshot(true, 17L);
        verify(cache).refreshAsync();
        assertEquals("同步失败", unchanged.get("syncWarning"));
        assertFalse(unchanged.containsKey("items"));
        assertFalse(unchanged.containsKey("collections"));
        assertEquals(second.items(), controller.items(false).get("data"));
        assertEquals(second.collections(), controller.collections(false).get("data"));
    }

    @Test
    void unconfiguredSnapshotDoesNotExposeEarlierDataOrStartWork() {
        when(cache.readSnapshot()).thenReturn(new ZoteroCache.Snapshot(
                List.of(Map.of("key", "FIRST001")), List.of(Map.of("key", "GROUP001")), 16, true));
        var reply = controller.snapshot(true, null);
        assertEquals(false, reply.get("configured"));
        assertFalse(reply.containsKey("items"));
        assertFalse(reply.containsKey("collections"));
        verify(cache, never()).refreshAsync();
    }

    @Test
    void snapshotChecksVisibilityBeforeReadingStatusOrTriggeringRefresh() {
        var request = new MockHttpServletRequest("GET", "/api/zotero/snapshot");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        when(config.visibilityLevel("Publications")).thenReturn("ROOT", "USER");
        when(auth.requireRoot(request)).thenThrow(new IllegalStateException("root"));
        when(auth.requireUser(request)).thenThrow(new IllegalStateException("user"));
        assertThrows(IllegalStateException.class, () -> controller.snapshot(true, null));
        assertThrows(IllegalStateException.class, () -> controller.snapshot(false, 10L));
        verify(auth).requireRoot(request);
        verify(auth).requireUser(request);
        verifyNoInteractions(service, cache);
    }

    @Test
    void activeAttachmentTypesDownloadAndPdfsRetainInlineViewing() throws Exception {
        for (var mime : List.of(MediaType.TEXT_HTML, MediaType.APPLICATION_PDF, MediaType.valueOf("image/svg+xml"))) {
            when(service.fetchItemFile("FILE0001")).thenReturn(
                    new ZoteroService.ProxiedFile(HttpStatus.OK, mime, 0, InputStream.nullInputStream()));
            var headers = controller.file("FILE0001").getHeaders();
            boolean pdf = mime.equals(MediaType.APPLICATION_PDF);
            assertEquals(pdf ? "inline" : "attachment", headers.getContentDisposition().getType());
            assertEquals("nosniff", headers.getFirst("X-Content-Type-Options"));
            if (!pdf) assertTrue(headers.getFirst("Content-Security-Policy").contains("sandbox"));
        }
    }
}
