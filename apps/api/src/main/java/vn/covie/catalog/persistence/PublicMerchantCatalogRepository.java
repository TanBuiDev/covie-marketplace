package vn.covie.catalog.persistence;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.covie.catalog.api.dto.publicview.PublicMerchantCatalogCursor;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.ListingKind;

public interface PublicMerchantCatalogRepository {
    List<CatalogItemType> findCatalogTypes(UUID merchantId);

    List<Row> findItems(UUID merchantId, PublicMerchantCatalogCursor cursor, int fetchLimit);

    List<Row> selected(UUID merchantId, List<UUID> ids);

    // Product cards resolve exactly one buyable variant at an actual branch.
    List<PromoRow> promotable(UUID merchantId, UUID locationId, List<UUID> ids, int limit);

    record PromoRow(Row item, UUID variantId, String variantName, UUID locationId) {}

    record Row(
            UUID itemId,
            CatalogItemType itemType,
            ListingKind listingKind,
            String name,
            String slug,
            Instant createdAt,
            long price,
            String currencyCode,
            UUID variantId, UUID locationId, boolean inStock,
            UUID primaryMediaId,
            String primaryMediaMimeType,
            String primaryMediaStorageKey) {}
}
