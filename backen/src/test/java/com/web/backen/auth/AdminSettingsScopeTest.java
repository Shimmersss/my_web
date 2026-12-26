package com.web.backen.auth;

import com.web.backen.config.BabelDocConfig;
import com.web.backen.config.LlmConfig;
import com.web.backen.config.ZoteroConfig;
import com.web.backen.github.GithubRankingService;
import com.web.backen.imagegen.ImageGenerationService;
import com.web.backen.matchmaking.MatchmakingTrialService;
import com.web.backen.ppt.PptCodexRunner;
import com.web.backen.ppt.PptGenerationService;
import com.web.backen.translate.LlmService;
import com.web.backen.translate.TranslationService;
import com.web.backen.zotero.ZoteroCache;
import com.web.backen.zotero.ZoteroService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.mock.web.MockHttpServletRequest;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class AdminSettingsScopeTest {
    private final AuthService auth = mock(AuthService.class);
    private final RuntimeConfigService runtime = mock(RuntimeConfigService.class);
    private final ZoteroCache cache = mock(ZoteroCache.class);
    private final PptGenerationService ppt = mock(PptGenerationService.class);
    private final TranslationService translation = mock(TranslationService.class);
    private final ImageGenerationService image = mock(ImageGenerationService.class);
    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final AdminAccountController controller = new AdminAccountController(
            auth, mock(QuotaService.class), runtime, mock(LlmService.class), mock(ZoteroService.class), cache,
            mock(GithubRankingService.class), ppt, translation, mock(PptCodexRunner.class),
            image, mock(MatchmakingTrialService.class));

    @Test void announcementAndPartialVisibilityDoNotPersistUnrelatedDefaults() {
        var db = new EmbeddedDatabaseBuilder().generateUniqueName(true)
                .setType(EmbeddedDatabaseType.H2).addScript("schema.sql").build();
        try {
            var jdbc = new JdbcTemplate(db);
            var service = new RuntimeConfigService(jdbc, new LlmConfig(), new BabelDocConfig(), new ZoteroConfig());
            String others = "SELECT COUNT(*) FROM app_settings WHERE setting_key NOT LIKE 'site.announcement.%' AND setting_key <> 'visibility.News'";
            int initial = jdbc.queryForObject(others, Integer.class);
            service.update(Map.of("announcement", Map.of("content", "测试", "enabled", true)));
            service.update(Map.of("visibility", Map.of("News", "USER")));
            assertEquals(initial, jdbc.queryForObject(others, Integer.class));
            assertEquals("测试", service.announcement().get("content"));
            assertEquals("USER", jdbc.queryForObject("SELECT setting_value FROM app_settings WHERE setting_key='visibility.News'", String.class));
        } finally {
            db.shutdown();
        }
    }

    @Test void editingCopyCannotStartFileCleanupOrASync() {
        Map<String, Object> body = Map.of("announcement", Map.of("enabled", false), "pptRetention", Map.of());
        assertEquals(200, controller.apiSettings(request, body).getStatusCode().value());
        var order = inOrder(auth, runtime);
        order.verify(auth).requireCsrf(request);
        order.verify(auth).requireRoot(request);
        order.verify(runtime).update(body);
        verifyNoInteractions(cache, ppt, translation, image);
    }

    @Test void onlyTheAddressedModuleRunsMaintenance() {
        controller.apiSettings(request, Map.of("translationRetention", Map.of("maxPerUser", 10)));
        verify(translation).cleanupHistory();
        verifyNoInteractions(cache, ppt, image);
        controller.apiSettings(request, Map.of("zotero", Map.of("userId", "library")));
        verify(cache).refreshAsync();
        verifyNoInteractions(ppt, image);
        controller.apiSettings(request, Map.of("pptRetention", Map.of("maxTotal", 8),
                "imageRetention", Map.of("maxTotal", 9)));
        verify(ppt).cleanupHistory();
        verify(image).cleanupHistory();
        verifyNoMoreInteractions(cache, ppt, translation, image);
    }

    @Test void aRejectedUpdateCannotStartMaintenance() {
        doThrow(new AuthException(403, "拒绝")).when(auth).requireRoot(request);
        var response = controller.apiSettings(request, Map.of("pptRetention", Map.of("maxPerUser", 2)));
        assertEquals(403, response.getStatusCode().value());
        verifyNoInteractions(runtime, cache, ppt, translation, image);
    }
}
