package com.web.backen.moonlit;

import com.web.backen.auth.AuthException;
import com.web.backen.auth.AuthUser;
import jakarta.servlet.http.HttpServletRequest;

/** Match the viewer who opened the workspace, not the owner of a report viewed by root. */
public final class MoonlitOwner {
    public static final String HEADER = "X-Moonlit-Owner";

    private MoonlitOwner() {}

    // Call only after authenticating the cookie. Older clients may omit this extra consistency check.
    public static AuthUser check(HttpServletRequest request, AuthUser viewer) {
        String expected = request.getHeader(HEADER);
        if (expected != null && !Long.toString(viewer.id()).equals(expected)) {
            throw new AuthException(403, "账号已切换，请刷新页面");
        }
        return viewer;
    }
}
