package com.web.backen.home;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.imagegen.ImageGenerationService;
import com.web.backen.imagegen.ImageGenerationSession;
import com.web.backen.ppt.PptGenerationService;
import com.web.backen.ppt.PptGenerationSession;
import com.web.backen.translate.TranslationService;
import com.web.backen.translate.TranslationSession;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class WorkspaceControllerTest {
    private final AuthService auth = mock(AuthService.class);
    private final RuntimeConfigService config = mock(RuntimeConfigService.class);
    private final TranslationService translations = mock(TranslationService.class);
    private final PptGenerationService presentations = mock(PptGenerationService.class);
    private final ImageGenerationService images = mock(ImageGenerationService.class);
    private MockMvc api;

    @BeforeEach void setup() {
        api = MockMvcBuilders.standaloneSetup(new WorkspaceController(auth, config, translations, presentations, images)).build();
        when(config.visibilityLevel(anyString())).thenReturn("USER");
    }

    @Test void guestsAndTrialUsersCannotReadHistory() throws Exception {
        when(auth.requireUser(any())).thenThrow(new AuthException(401, "请先登录"), new AuthException(403, "内测"));
        api.perform(get("/api/workspace/tasks")).andExpect(status().isUnauthorized());
        api.perform(get("/api/workspace/tasks")).andExpect(status().isForbidden());
        verifyNoInteractions(translations, presentations, images);
    }

    @Test void pauseAndVisibilityAreEnforcedBeforeReadingAnySession() throws Exception {
        when(auth.requireUser(any())).thenReturn(new AuthUser(2, "user", "USER", 0, true));
        when(config.pausedFeatures()).thenReturn(List.of("Contact"));
        when(config.visibilityLevel("Translate")).thenReturn("ROOT");
        when(config.visibilityLevel("ImageGenerate")).thenReturn("unknown");
        api.perform(get("/api/workspace/tasks")).andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty());
        verifyNoInteractions(translations, presentations, images);
    }

    @Test void regularUserHistoryLimitsFilenamesAndUsesTheSessionOwnerOnly() throws Exception {
        var user = new AuthUser(9, "member", "USER", 30, true);
        when(auth.requireUser(any())).thenReturn(user);
        var own = mock(TranslationSession.class);
        when(own.getUserId()).thenReturn(9L);
        when(own.getTaskId()).thenReturn("own");
        when(own.getFileName()).thenReturn("folder/" + "𠀀".repeat(108) + ".pdf");
        when(own.getStatus()).thenReturn("completed");
        when(own.getProgress()).thenReturn(120.0);
        var another = mock(TranslationSession.class);
        when(another.getUserId()).thenReturn(8L);
        when(another.getFileName()).thenReturn("unrelated.pdf");
        when(translations.getRecentSessions(user)).thenReturn(List.of(another, own));
        api.perform(get("/api/workspace/tasks").param("userId", "8"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].taskId").value("own"))
                .andExpect(jsonPath("$.data[0].progress").value(100))
                .andExpect(jsonPath("$.data[0].title").value("𠀀".repeat(99) + "…"));
    }

    @Test void rootPersonalHistoryIsSortedAndDoesNotExposeSecretsOrOtherOwners() throws Exception {
        var root = new AuthUser(3, "root", "ROOT", 0, true);
        when(auth.requireUser(any())).thenReturn(root);
        when(config.visibilityLevel("ImageGenerate")).thenReturn("ROOT");
        var translation = mock(TranslationSession.class);
        when(translation.getUserId()).thenReturn(3L);
        when(translation.getTaskId()).thenReturn("t");
        when(translation.getFileName()).thenReturn("C:\\private\\secret/path/paper.pdf");
        when(translation.getProgress()).thenReturn(75.6);
        when(translation.getUpdatedAt()).thenReturn(5L);
        when(translation.getStatus()).thenReturn("translating");
        var preview = mock(TranslationSession.class);
        when(preview.getUserId()).thenReturn(3L);
        when(preview.getStatus()).thenReturn("preview");
        when(translations.getRecentSessions(root)).thenReturn(List.of(preview, translation, mock(TranslationSession.class)));
        var presentation = mock(PptGenerationSession.class);
        when(presentation.getUserId()).thenReturn(3L);
        when(presentation.getTaskId()).thenReturn("p");
        when(presentation.getAccessToken()).thenReturn("secret");
        when(presentation.getUpdatedAt()).thenReturn(1L);
        when(presentation.getStatus()).thenReturn("error");
        when(presentations.getRecentSessions(root, null)).thenReturn(List.of(presentation, mock(PptGenerationSession.class)));
        var image = mock(ImageGenerationSession.class);
        when(image.getUserId()).thenReturn(3L);
        when(image.getTaskId()).thenReturn("i");
        when(image.getPrompt()).thenReturn("secret");
        when(image.getUpdatedAt()).thenReturn(10L);
        when(image.getStatus()).thenReturn("completed");
        when(images.recent(root)).thenReturn(List.of(mock(ImageGenerationSession.class), image));

        api.perform(get("/api/workspace/tasks").param("userId", "0").header("X-Ppt-Task-Tokens", "secret"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.length()").value(3))
                .andExpect(jsonPath("$.data[0].taskId").value("i"))
                .andExpect(jsonPath("$.data[1].title").value("paper.pdf"))
                .andExpect(jsonPath("$.data[1].progress").value(76))
                .andExpect(jsonPath("$.data[2].taskId").value("p"))
                .andExpect(content().string(not(containsString("secret"))))
                .andExpect(content().string(not(containsString("userId"))));
    }
}
