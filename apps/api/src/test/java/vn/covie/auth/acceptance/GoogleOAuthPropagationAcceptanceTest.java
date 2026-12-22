package vn.covie.auth.acceptance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import vn.covie.auth.api.GoogleAuthController;
import vn.covie.auth.oauth.GoogleAuthIntent;
import vn.covie.auth.oauth.GoogleOAuthSuccessHandler;
import vn.covie.auth.security.AuthProperties;
import vn.covie.auth.security.SafeReturnTo;

@AutoConfigureMockMvc
class GoogleOAuthPropagationAcceptanceTest extends AuthAcceptanceSupport {
    @Autowired MockMvc mvc;
    @Autowired GoogleOAuthSuccessHandler googleSuccess;
    @Autowired AuthProperties authProperties;

    @Test
    void newGoogleOnboardingPropagatesRememberMeAndReturnToThroughReadOnlyStatusAndCompletion() throws Exception {
        String subject = "google-prop-" + UUID.randomUUID();
        String email = "alice-" + UUID.randomUUID() + "@example.com";

        OidcUser oidc = mock(OidcUser.class);
        when(oidc.getSubject()).thenReturn(subject);
        when(oidc.getEmail()).thenReturn(email);
        when(oidc.getClaim("email_verified")).thenReturn(true);
        when(oidc.getFullName()).thenReturn("Alice CoVie");

        MockHttpServletRequest callback = new MockHttpServletRequest("GET", "/api/v1/auth/google/callback/google");
        var handshake = callback.getSession(true);
        handshake.setAttribute(GoogleAuthController.SESSION_INTENT, GoogleAuthIntent.LOGIN.name());
        handshake.setAttribute(GoogleAuthController.SESSION_REMEMBER_ME, true);
        handshake.setAttribute(GoogleAuthController.SESSION_RETURN_TO, "/checkout?from=google");
        MockHttpServletResponse callbackResponse = new MockHttpServletResponse();

        googleSuccess.onAuthenticationSuccess(
                callback,
                callbackResponse,
                new OAuth2AuthenticationToken(oidc, List.of(), "google"));

        assertThat(callbackResponse.getRedirectedUrl()).isEqualTo("/onboarding/password");
        String rawTicket = extractCookieValue(callbackResponse, authProperties.cookies().actionName());

        // Read-only status endpoint returns valid metadata without consuming the ticket.
        mvc.perform(get("/api/v1/auth/onboarding/status")
                        .cookie(new Cookie(authProperties.cookies().actionName(), rawTicket)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.purpose").value("ONBOARDING"))
                .andExpect(jsonPath("$.emailMasked").value("a***@example.com"))
                .andExpect(jsonPath("$.rememberMe").value(true))
                .andExpect(jsonPath("$.returnTo").value("/checkout?from=google"));

        // Completing onboarding preserves rememberMe=true (Max-Age present) and returns sanitized returnTo.
        Cookie csrf = mvc.perform(get("/api/v1/auth/csrf"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getCookie("COVIE-XSRF-TOKEN");
        MvcResult done = mvc.perform(post("/api/v1/auth/onboarding/set-password")
                        .cookie(new Cookie(authProperties.cookies().actionName(), rawTicket), csrf)
                        .header("X-CSRF-Token", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"Password-Propagation-99\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.persistent").value(true))
                .andExpect(jsonPath("$.returnTo").value("/checkout?from=google"))
                .andReturn();

        assertThat(done.getResponse().getHeaders("Set-Cookie").stream()
                .filter(h -> h.startsWith(authProperties.cookies().refreshName() + "="))
                .findFirst().orElseThrow()).contains("Max-Age=");

        // Ticket is now consumed so status reports valid=false.
        mvc.perform(get("/api/v1/auth/onboarding/status")
                        .cookie(new Cookie(authProperties.cookies().actionName(), rawTicket)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(false));
    }

    @Test
    void safeReturnToRejectsExternalAndAuthLoopTargets() {
        assertThat(SafeReturnTo.sanitize("https://evil.example/steal")).isEqualTo("/");
        assertThat(SafeReturnTo.sanitize("//evil.example")).isEqualTo("/");
        assertThat(SafeReturnTo.sanitize("/api/v1/me")).isEqualTo("/");
        assertThat(SafeReturnTo.sanitize("/login?next=/")).isEqualTo("/");
        assertThat(SafeReturnTo.sanitize("/%2f/evil.example")).isEqualTo("/");
        assertThat(SafeReturnTo.sanitize("/orders/123?tab=support")).isEqualTo("/orders/123?tab=support");
    }

    private String extractCookieValue(MockHttpServletResponse response, String name) {
        String header = response.getHeaders("Set-Cookie").stream()
                .filter(h -> h.startsWith(name + "="))
                .findFirst()
                .orElseThrow();
        return header.substring(name.length() + 1, header.indexOf(';'));
    }
}
