package vn.covie.checkout.api.dto;

import jakarta.validation.constraints.NotBlank;

public record CheckoutCommitRequest(@NotBlank String checkoutToken, java.time.Instant appointmentStart) {
    public CheckoutCommitRequest(String checkoutToken) { this(checkoutToken,null); }
}
