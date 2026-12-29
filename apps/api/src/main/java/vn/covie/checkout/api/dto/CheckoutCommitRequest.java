package vn.covie.checkout.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record CheckoutCommitRequest(@NotBlank String checkoutToken, Instant appointmentStart,
        @Size(max=500) String buyerNote) {
    public CheckoutCommitRequest(String checkoutToken,Instant appointmentStart) { this(checkoutToken,appointmentStart,null); }
    public CheckoutCommitRequest(String checkoutToken) { this(checkoutToken,null,null); }
}
