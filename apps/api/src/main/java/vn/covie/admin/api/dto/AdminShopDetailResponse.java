package vn.covie.admin.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.merchants.model.MerchantLocationStatus;
import vn.covie.merchants.model.PinSource;

public record AdminShopDetailResponse(
        UUID id,
        UUID merchantProfileId,
        String merchantName,
        String name,
        String addressText,
        UUID locationAreaId,
        String locationAreaName,
        MerchantLocationStatus locationStatus,
        PinSource pinSource,
        String timezone,
        boolean pickupEnabled,
        boolean sellerDeliveryEnabled,
        boolean serviceEnabled,
        Long minimumDeliveryOrder,
        String currencyCode,
        Instant createdAt,
        Instant updatedAt
) {}
