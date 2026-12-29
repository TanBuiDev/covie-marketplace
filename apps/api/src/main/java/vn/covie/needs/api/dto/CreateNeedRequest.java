package vn.covie.needs.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import vn.covie.catalog.model.ListingKind;
import vn.covie.needs.model.NeedType;

public record CreateNeedRequest(
        @NotNull NeedType type,
        @NotNull UUID categoryId,
        @NotBlank @Size(max = 220) String title,
        @NotBlank @Size(max = 500) String queryText,
        @Size(max = 4000) String description,
        @Positive Long requestedQuantity,
        UUID addressId,
        Double lat,
        Double lng,
        @Positive int radiusMeters,
        @NotNull Instant expiresAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) ListingKind listingKind,
        @JsonInclude(JsonInclude.Include.NON_NULL) Long budgetMinVnd,
        @JsonInclude(JsonInclude.Include.NON_NULL) Long budgetMaxVnd,
        @JsonInclude(JsonInclude.Include.NON_NULL) LocalDate desiredOn,
        @JsonInclude(JsonInclude.Include.NON_NULL) @Size(max = 3) List<@NotBlank @Size(max = 349528) String> referenceImages) {
    public CreateNeedRequest(NeedType type, UUID categoryId, String title, String queryText, String description,
            Long requestedQuantity, UUID addressId, Double lat, Double lng, int radiusMeters, Instant expiresAt) {
        this(type, categoryId, title, queryText, description, requestedQuantity, addressId, lat, lng, radiusMeters,
                expiresAt, null, null, null, null, null);
    }
}
