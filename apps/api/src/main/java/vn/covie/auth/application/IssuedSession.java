package vn.covie.auth.application;

import java.time.Instant;
import java.util.UUID;
import vn.covie.auth.security.IssuedAccessToken;

public record IssuedSession(
        UUID sessionId,
        String rawRefreshToken,
        Instant refreshExpiresAt,
        IssuedAccessToken accessToken,
        boolean persistent) {

    public IssuedSession(
            UUID sessionId,
            String rawRefreshToken,
            Instant refreshExpiresAt,
            IssuedAccessToken accessToken) {
        this(sessionId, rawRefreshToken, refreshExpiresAt, accessToken, true);
    }
}
