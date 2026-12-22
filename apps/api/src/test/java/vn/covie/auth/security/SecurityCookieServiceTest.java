package vn.covie.auth.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;

class SecurityCookieServiceTest {
    private final SecurityCookieService cookies = new SecurityCookieService(new AuthProperties(
            "https://covie.test", Duration.ofMinutes(15), Duration.ofDays(30), Duration.ofMinutes(10),
            new AuthProperties.Jwt("key", null, null),
            new AuthProperties.Cookies(false, "Lax", "covie_at", "covie_rt", "covie_auth_action")));

    @Test
    void scopesRefreshAndActionCookiesToAuthEndpoints() {
        MockHttpServletResponse response = new MockHttpServletResponse();
        Instant expiry = Instant.now().plus(Duration.ofDays(30));

        cookies.writeAccessCookie(response, "opaque-access", expiry, true);
        cookies.writeRefreshCookie(response, "opaque-refresh", expiry, true);
        cookies.writeActionTicketCookie(response, "opaque-ticket", expiry);

        assertThat(response.getHeaders("Set-Cookie"))
                .filteredOn(value -> value.startsWith("covie_rt=") || value.startsWith("covie_auth_action="))
                .allSatisfy(value -> assertThat(value).contains("HttpOnly", "SameSite=Lax", "Path=/api/v1/auth", "Max-Age="));
    }

    @Test
    void omitsMaxAgeWhenSessionIsNotPersistent() {
        MockHttpServletResponse response = new MockHttpServletResponse();
        Instant expiry = Instant.now().plus(Duration.ofHours(24));

        cookies.writeAccessCookie(response, "opaque-access", expiry, false);
        cookies.writeRefreshCookie(response, "opaque-refresh", expiry, false);

        assertThat(response.getHeaders("Set-Cookie"))
                .hasSize(2)
                .allSatisfy(value -> assertThat(value)
                        .contains("HttpOnly", "SameSite=Lax")
                        .doesNotContain("Max-Age=")
                        .doesNotContain("Expires="));
    }

    @Test
    void clearsAllAuthCookies() {
        MockHttpServletResponse response = new MockHttpServletResponse();

        cookies.clearAllAuthCookies(response);

        assertThat(response.getHeaders("Set-Cookie")).hasSize(3).allSatisfy(value -> assertThat(value).contains("Max-Age=0"));
    }
}
