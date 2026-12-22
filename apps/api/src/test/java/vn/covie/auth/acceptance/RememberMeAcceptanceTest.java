package vn.covie.auth.acceptance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import vn.covie.auth.model.AuthSessionEntity;
import vn.covie.auth.security.AuthProperties;
import vn.covie.users.model.UserEntity;
import vn.covie.users.model.UserIdentityEntity;

@AutoConfigureMockMvc
class RememberMeAcceptanceTest extends AuthAcceptanceSupport {
    @Autowired MockMvc mvc;
    @Autowired AuthProperties authProperties;

    @Test
    void rememberMeFalseIssuesSessionCookiesAnd24hAbsoluteTtlPreservedAcrossRefresh() throws Exception {
        String email = "session-only-" + UUID.randomUUID() + "@example.com";
        String password = "Session-Only-Password-42";
        UserEntity user = activeUser("Session Only User");
        identities.saveAndFlush(UserIdentityEntity.email(
                UUID.randomUUID(), user.getId(), email, passwords.encode(password), Instant.now()));

        Cookie csrf = mvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("COVIE-XSRF-TOKEN");

        Instant beforeLogin = Instant.now();
        MvcResult loginResult = mvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf)
                        .header("X-CSRF-Token", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\",\"rememberMe\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persistent").value(false))
                .andReturn();

        List<String> setCookies = loginResult.getResponse().getHeaders("Set-Cookie");
        String accessHeader = findHeader(setCookies, authProperties.cookies().accessName());
        String refreshHeader = findHeader(setCookies, authProperties.cookies().refreshName());
        assertThat(accessHeader).contains("HttpOnly").doesNotContain("Max-Age=").doesNotContain("Expires=");
        assertThat(refreshHeader).contains("HttpOnly").contains("Path=/api/v1/auth").doesNotContain("Max-Age=").doesNotContain("Expires=");

        UUID sessionId = UUID.fromString(extractJsonField(loginResult, "sessionId"));
        AuthSessionEntity stored = sessions.findById(sessionId).orElseThrow();
        assertThat(stored.isPersistent()).isFalse();
        assertThat(stored.getExpiresAt()).isBetween(
                beforeLogin.plus(Duration.ofHours(23).plusMinutes(55)),
                beforeLogin.plus(Duration.ofHours(24).plusMinutes(5)));

        // Refresh must preserve persistent=false (still session cookies) and NOT slide session expiry.
        String rawRt = cookieValue(refreshHeader, authProperties.cookies().refreshName());
        Cookie csrf2 = mvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("COVIE-XSRF-TOKEN");

        MvcResult refreshResult = mvc.perform(post("/api/v1/auth/refresh")
                        .cookie(new Cookie(authProperties.cookies().refreshName(), rawRt), csrf2)
                        .header("X-CSRF-Token", csrf2.getValue()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persistent").value(false))
                .andReturn();

        List<String> refreshCookies = refreshResult.getResponse().getHeaders("Set-Cookie");
        assertThat(findHeader(refreshCookies, authProperties.cookies().accessName()))
                .doesNotContain("Max-Age=").doesNotContain("Expires=");
        assertThat(findHeader(refreshCookies, authProperties.cookies().refreshName()))
                .doesNotContain("Max-Age=").doesNotContain("Expires=");
        assertThat(sessions.findById(sessionId).orElseThrow().getExpiresAt()).isEqualTo(stored.getExpiresAt());
    }

    @Test
    void rememberMeTrueIssuesPersistentCookiesAnd30dAbsoluteTtlPreservedAcrossRefreshAndLogoutRevokes() throws Exception {
        String email = "persistent-" + UUID.randomUUID() + "@example.com";
        String password = "Persistent-Password-42";
        UserEntity user = activeUser("Persistent User");
        identities.saveAndFlush(UserIdentityEntity.email(
                UUID.randomUUID(), user.getId(), email, passwords.encode(password), Instant.now()));

        Cookie csrf = mvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("COVIE-XSRF-TOKEN");

        Instant beforeLogin = Instant.now();
        MvcResult loginResult = mvc.perform(post("/api/v1/auth/login")
                        .cookie(csrf)
                        .header("X-CSRF-Token", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\",\"rememberMe\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persistent").value(true))
                .andReturn();

        List<String> setCookies = loginResult.getResponse().getHeaders("Set-Cookie");
        String accessHeader = findHeader(setCookies, authProperties.cookies().accessName());
        String refreshHeader = findHeader(setCookies, authProperties.cookies().refreshName());
        assertThat(accessHeader).contains("HttpOnly", "Max-Age=");
        assertThat(refreshHeader).contains("HttpOnly", "Path=/api/v1/auth", "Max-Age=");

        UUID sessionId = UUID.fromString(extractJsonField(loginResult, "sessionId"));
        AuthSessionEntity stored = sessions.findById(sessionId).orElseThrow();
        assertThat(stored.isPersistent()).isTrue();
        assertThat(stored.getExpiresAt()).isBetween(
                beforeLogin.plus(Duration.ofDays(29).plusHours(23)),
                beforeLogin.plus(Duration.ofDays(30).plusMinutes(5)));

        String rawRt = cookieValue(refreshHeader, authProperties.cookies().refreshName());
        Cookie csrf2 = mvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("COVIE-XSRF-TOKEN");

        MvcResult refreshResult = mvc.perform(post("/api/v1/auth/refresh")
                        .cookie(new Cookie(authProperties.cookies().refreshName(), rawRt), csrf2)
                        .header("X-CSRF-Token", csrf2.getValue()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persistent").value(true))
                .andReturn();

        String rotatedRtHeader = findHeader(refreshResult.getResponse().getHeaders("Set-Cookie"), authProperties.cookies().refreshName());
        assertThat(rotatedRtHeader).contains("Max-Age=");
        String rotatedRt = cookieValue(rotatedRtHeader, authProperties.cookies().refreshName());

        // Logout revokes the session and clears auth cookies.
        Cookie csrf3 = mvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("COVIE-XSRF-TOKEN");
        MvcResult logoutResult = mvc.perform(post("/api/v1/auth/logout")
                        .cookie(new Cookie(authProperties.cookies().refreshName(), rotatedRt), csrf3)
                        .header("X-CSRF-Token", csrf3.getValue()))
                .andExpect(status().isNoContent())
                .andReturn();
        assertThat(sessions.findById(sessionId).orElseThrow().getRevokedAt()).isNotNull();
        assertThat(findHeader(logoutResult.getResponse().getHeaders("Set-Cookie"), authProperties.cookies().refreshName()))
                .contains("Max-Age=0");
    }

    private String findHeader(List<String> headers, String cookieName) {
        return headers.stream()
                .filter(h -> h.startsWith(cookieName + "="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Missing Set-Cookie for " + cookieName + " in " + headers));
    }

    private String cookieValue(String header, String cookieName) {
        return header.substring(cookieName.length() + 1, header.indexOf(';'));
    }

    private String extractJsonField(MvcResult result, String field) throws Exception {
        String body = result.getResponse().getContentAsString();
        var match = java.util.regex.Pattern.compile("\"" + field + "\":\"([^\"]+)\"").matcher(body);
        if (!match.find()) throw new AssertionError("Missing field " + field + " in " + body);
        return match.group(1);
    }
}
