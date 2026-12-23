package vn.covie.catalog.api.dto.publicview;

import java.util.UUID;
import vn.covie.shared.money.Money;

public record PublicOfferResponse(UUID locationVariantId, boolean available, Money price, Integer preparationTimeMinutes,
        @io.swagger.v3.oas.annotations.media.Schema(nullable=true, description="Available units for tracked inventory; null for untracked products and services.") Long stockQuantity) {}
