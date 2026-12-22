package vn.covie.auth.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.auth.model.AuthSessionEntity;

public record AuthSessionSummaryResponse(
        UUID id,
        String deviceName,
        boolean current,
        boolean persistent,
        Instant createdAt,
        Instant lastUsedAt,
        Instant expiresAt) {
    public static AuthSessionSummaryResponse from(AuthSessionEntity session, UUID currentSessionId) {
        return new AuthSessionSummaryResponse(
                session.getId(),
                session.getDeviceName(),
                session.getId().equals(currentSessionId),
                session.isPersistent(),
                session.getCreatedAt(),
                session.getLastUsedAt(),
                session.getExpiresAt());
    }
}
