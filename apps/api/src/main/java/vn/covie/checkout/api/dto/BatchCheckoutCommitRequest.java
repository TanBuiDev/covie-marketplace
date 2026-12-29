package vn.covie.checkout.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record BatchCheckoutCommitRequest(@NotEmpty @Size(max=20) List<@NotNull @Valid Group> groups) {
    @io.swagger.v3.oas.annotations.media.Schema(name="BatchCheckoutCommitGroup")
    public record Group(@NotNull UUID cartId, @NotBlank @Size(max=128) String checkoutToken,
            Instant appointmentStart, @Size(max=500) String buyerNote) {}
}
