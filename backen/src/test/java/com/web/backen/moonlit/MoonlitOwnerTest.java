package com.web.backen.moonlit;

import com.web.backen.auth.AuthController;
import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthExceptionHandler;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.QuotaService;
import com.web.backen.auth.RuntimeConfigService;
import com.web.backen.config.AuthConfig;
import com.web.backen.matchmaking.MatchmakingController;
import com.web.backen.matchmaking.MatchmakingService;
import com.web.backen.matchmaking.MatchmakingTrialService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabase;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Map;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MoonlitOwnerTest {
    private static final String READINGS = "/api/matchmaking";
    private static final String CHECKIN = "/api/auth/daily-checkin";
    private final MatchmakingService readings = mock(MatchmakingService.class);
    private final MatchmakingTrialService trials = mock(MatchmakingTrialService.class);
    private final RuntimeConfigService runtime = mock(RuntimeConfigService.class);
    private final MoonlitService draws = mock(MoonlitService.class);
    private final QuotaService quota = mock(QuotaService.class);
    private EmbeddedDatabase database;
    private MockMvc mvc;
    private AuthService.AuthSession member;
    private AuthService.AuthSession trial;
    private AuthService.AuthSession root;

    @BeforeEach void setup() {
        database = new EmbeddedDatabaseBuilder().generateUniqueName(true).setType(EmbeddedDatabaseType.H2)
                .addScript("schema.sql").build();
        var db = new JdbcTemplate(database);
        db.update("""
                INSERT INTO users(id, username, password_hash, role, credits) VALUES
                (1, 'first', 'x', 'USER', 20), (2, 'second', 'x', 'USER', 20),
                (3, 'trial', 'x', 'MATCHMAKING_TRIAL', 0), (4, 'admin', 'x', 'ROOT', 20)
                """);
        var auth = new AuthService(db, new AuthConfig());
        member = auth.createSessionForUser(2);
        trial = auth.createSessionForUser(3);
        root = auth.createSessionForUser(4);
        mvc = MockMvcBuilders.standaloneSetup(new AuthController(auth, quota, runtime, trials),
                        new MatchmakingController(readings, auth, runtime, quota, trials), new MoonlitController(draws, auth))
                .setControllerAdvice(new AuthExceptionHandler()).build();
    }

    @AfterEach void close() { database.shutdown(); }

    private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, AuthService.AuthSession user) {
        return request.cookie(new Cookie(AuthService.COOKIE_NAME, user.token())).header("X-CSRF-Token", user.csrfToken());
    }

    @Test void anotherTabsValidCookieAndCsrfCannotChangeOrReadTheOriginalWorkspace() throws Exception {
        // The account in this tab is 1. The shared browser has already switched to account 2.
        for (var request : List.of(
                get(READINGS + "/status"), get(READINGS + "/tasks"), get(READINGS + "/tasks/job"),
                get(READINGS + "/tarot-draws/current"), get(READINGS + "/reports"),
                get(READINGS + "/reports/latest"), get(READINGS + "/reports/archive"),
                get(READINGS + "/reports/report"), get("/api/moonlit/state"), get("/api/moonlit/receipt").param("requestId", "test"),
                post(READINGS + "/tarot-draws"), post(READINGS + "/tarot-draws/deck/picks"),
                post(READINGS + "/reports"), delete(READINGS + "/reports/report"), delete(READINGS + "/data"),
                post(CHECKIN), post("/api/moonlit/draw"))) {
            mvc.perform(as(request, member).header(MoonlitOwner.HEADER, "1").contentType("application/json").content("{}"))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value(403))
                    .andExpect(jsonPath("$.message").value("账号已切换，请刷新页面"));
        }
        verifyNoInteractions(readings, quota, trials, draws, runtime);
    }

    @Test void matchingViewerAndLegacyRequestsRequireTheSamePrivilegesAndCsrf() throws Exception {
        when(quota.claimDailyCheckin(2)).thenReturn(Map.of("claimed", true));
        when(readings.deleteAll(member.user())).thenReturn(Map.of("deleted", true));
        for (String owner : List.of("", "2")) {
            var checkin = as(post(CHECKIN), member);
            var deletion = as(delete(READINGS + "/data"), member);
            if (!owner.isEmpty()) {
                checkin.header(MoonlitOwner.HEADER, owner);
                deletion.header(MoonlitOwner.HEADER, owner);
            }
            mvc.perform(checkin).andExpect(status().isOk()).andExpect(jsonPath("$.data.claimed").value(true));
            mvc.perform(deletion).andExpect(status().isOk()).andExpect(jsonPath("$.data.deleted").value(true));
        }
        var cookie = new Cookie(AuthService.COOKIE_NAME, member.token());
        mvc.perform(post(CHECKIN).cookie(cookie).header(MoonlitOwner.HEADER, "2")).andExpect(status().isForbidden());
        mvc.perform(delete(READINGS + "/data").cookie(cookie).header(MoonlitOwner.HEADER, "2"))
                .andExpect(status().isForbidden());
        mvc.perform(get(READINGS + "/reports").header(MoonlitOwner.HEADER, "2")).andExpect(status().isUnauthorized());
        verify(quota, times(2)).claimDailyCheckin(2);
        verify(readings, times(2)).deleteAll(member.user());
    }

    @Test void viewerIsIndependentOfTheRootArchiveUsernameFilter() throws Exception {
        when(readings.reportArchive(root.user(), 1, 10, "first")).thenReturn(Map.of("total", 1));
        mvc.perform(as(get(READINGS + "/reports/archive").param("owner", "first"), root)
                        .header(MoonlitOwner.HEADER, "4"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(1));
        mvc.perform(as(get(READINGS + "/reports/archive").param("owner", "first"), root)
                        .header(MoonlitOwner.HEADER, "1"))
                .andExpect(status().isForbidden());
        verify(readings).reportArchive(root.user(), 1, 10, "first");
    }

    @Test void trialUsesItsOwnSessionAndStillChecksRevocation() throws Exception {
        when(readings.currentTarot(trial.user())).thenReturn(Map.of("available", true));
        mvc.perform(as(get(READINGS + "/tarot-draws/current"), trial).header(MoonlitOwner.HEADER, "1"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(trials);
        mvc.perform(as(get(READINGS + "/tarot-draws/current"), trial).header(MoonlitOwner.HEADER, "3"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.available").value(true));
        mvc.perform(as(post(CHECKIN), trial).header(MoonlitOwner.HEADER, "3")).andExpect(status().isForbidden());
        mvc.perform(as(delete(READINGS + "/data"), trial).header(MoonlitOwner.HEADER, "3"))
                .andExpect(status().isForbidden());
        when(trials.requireEnabled(3)).thenThrow(new AuthException(400, "已撤销"));
        mvc.perform(as(get(READINGS + "/tarot-draws/current"), trial).header(MoonlitOwner.HEADER, "3"))
                .andExpect(status().isBadRequest());
        verify(readings).currentTarot(trial.user());
        verifyNoMoreInteractions(readings);
        verifyNoInteractions(quota);
    }
}
