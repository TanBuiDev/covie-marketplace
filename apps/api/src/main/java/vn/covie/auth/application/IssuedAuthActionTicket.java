package vn.covie.auth.application;

import java.time.Instant;
import java.util.UUID;
import vn.covie.auth.model.AuthActionPurpose;

public record IssuedAuthActionTicket(
        String rawToken,
        AuthActionPurpose purpose,
        Instant expiresAt,
        UUID userId,
        boolean rememberMe,
        String returnTo) {

    public IssuedAuthActionTicket(String rawToken, AuthActionPurpose purpose, Instant expiresAt, UUID userId) {
        this(rawToken, purpose, expiresAt, userId, false, null);
    }
}
