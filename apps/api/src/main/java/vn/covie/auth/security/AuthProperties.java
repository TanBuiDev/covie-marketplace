package vn.covie.auth.security;

import java.nio.file.Path;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

@ConfigurationProperties(prefix = "covie.auth")
public record AuthProperties(
        String issuer,
        Duration accessTokenTtl,
        Duration refreshTokenTtl,
        Duration sessionRefreshTokenTtl,
        Duration actionTicketTtl,
        Jwt jwt,
        Cookies cookies) {

    @ConstructorBinding
    public AuthProperties {}

    public AuthProperties(
            String issuer,
            Duration accessTokenTtl,
            Duration refreshTokenTtl,
            Duration actionTicketTtl,
            Jwt jwt,
            Cookies cookies) {
        this(issuer, accessTokenTtl, refreshTokenTtl, Duration.ofHours(24), actionTicketTtl, jwt, cookies);
    }

    public Duration effectiveSessionRefreshTokenTtl() {
        return sessionRefreshTokenTtl != null ? sessionRefreshTokenTtl : Duration.ofHours(24);
    }

    public record Jwt(String keyId, Path privateKeyPath, Path publicKeyPath) {}
    public record Cookies(boolean secure, String sameSite, String accessName, String refreshName, String actionName) {}
}
