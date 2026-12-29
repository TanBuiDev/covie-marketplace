package vn.covie.engagement.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.ListingKind;

public record FavoriteItemSummaryResponse(
        UUID itemId,
        String name,
        String slug,
        CatalogItemType itemType,
        ListingKind listingKind,
        UUID merchantId,
        String merchantName,
        String merchantSlug,
        Long priceFromVnd,
        String currencyCode,
        String primaryImageUrl,
        boolean available,
        Instant favoritedAt,
        UUID variantId,
        UUID locationId) {}
