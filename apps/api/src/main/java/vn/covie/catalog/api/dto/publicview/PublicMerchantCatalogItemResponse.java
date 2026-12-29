package vn.covie.catalog.api.dto.publicview;

import java.util.UUID;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.ListingKind;
import vn.covie.shared.money.Money;

public record PublicMerchantCatalogItemResponse(
        UUID id,
        CatalogItemType type,
        ListingKind listingKind,
        String name,
        String slug,
        PublicMediaResponse primaryMedia,
        Money priceFrom, UUID variantId, UUID locationId, boolean inStock,
        vn.covie.promotions.application.DealService.ItemPromotion promotion) {
    public PublicMerchantCatalogItemResponse(UUID id,CatalogItemType type,ListingKind listingKind,String name,String slug,
            PublicMediaResponse primaryMedia,Money priceFrom) {
        this(id,type,listingKind,name,slug,primaryMedia,priceFrom,null,null,true,null);
    }
}
