package vn.covie.auth.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.auth.application.IssuedSession;

public record AuthSessionResponse(
        UUID sessionId,
        Instant expiresAt,
        boolean persistent,
        String returnTo) {

    public AuthSessionResponse(UUID sessionId, Instant expiresAt, boolean persistent) {
        this(sessionId, expiresAt, persistent, null);
    }

    public static AuthSessionResponse from(IssuedSession session) {
        return from(session, null);
    }

    public static AuthSessionResponse from(IssuedSession session, String returnTo) {
        return new AuthSessionResponse(session.sessionId(), session.refreshExpiresAt(), session.persistent(), returnTo);
    }
}
