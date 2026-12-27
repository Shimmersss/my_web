package com.web.backen.media;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthService;
import com.web.backen.auth.AuthUser;
import jakarta.servlet.http.HttpServletRequest;

/** Bind a tab's requests to its original account even if another tab replaces the login cookie. */
public final class MediaAccess {
    private MediaAccess() {}

    public static AuthUser user(AuthService auth, HttpServletRequest request) {
        AuthUser viewer = auth.requireUser(request);
        String expected = request.getHeader("X-Media-Owner");
        // Native video, audio and image requests have only the authenticated cookie.
        if (expected != null && !Long.toString(viewer.id()).equals(expected)) {
            throw new AuthException(403, "账号已切换，请刷新页面");
        }
        return viewer;
    }
}
