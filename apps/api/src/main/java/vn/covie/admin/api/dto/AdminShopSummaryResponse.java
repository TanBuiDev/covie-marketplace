package vn.covie.admin.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.merchants.model.MerchantLocationStatus;

public record AdminShopSummaryResponse(
        UUID id,
        UUID merchantProfileId,
        String merchantName,
        String name,
        String addressText,
        UUID locationAreaId,
        String locationAreaName,
        MerchantLocationStatus locationStatus,
        boolean pickupEnabled,
        boolean sellerDeliveryEnabled,
        boolean serviceEnabled,
        Instant createdAt,
        Instant updatedAt
) {}
