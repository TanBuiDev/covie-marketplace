package vn.covie.auth.api.dto;

import java.time.Instant;
import vn.covie.auth.model.AuthActionPurpose;

public record OnboardingStatusResponse(
        boolean valid,
        AuthActionPurpose purpose,
        String emailMasked,
        Instant expiresAt,
        boolean rememberMe,
        String returnTo) {

    public static OnboardingStatusResponse invalid() {
        return new OnboardingStatusResponse(false, null, null, null, false, "/");
    }
}
