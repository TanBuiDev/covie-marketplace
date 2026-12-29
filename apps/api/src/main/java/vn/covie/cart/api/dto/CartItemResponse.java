package vn.covie.cart.api.dto;

import java.util.UUID;
import vn.covie.catalog.api.dto.publicview.PublicMediaResponse;
import vn.covie.catalog.model.ListingKind;
import vn.covie.shared.money.Money;

public record CartItemResponse(UUID id, UUID locationVariantId, long quantity, long priceSnapshot, String itemName,
        UUID catalogItemId, UUID variantId, String variantName, ListingKind listingKind, PublicMediaResponse primaryMedia,
        Money unitPrice, boolean available, Long availableQuantity) {
    public CartItemResponse(UUID id,UUID locationVariantId,long quantity,long priceSnapshot,String itemName) {
        this(id,locationVariantId,quantity,priceSnapshot,itemName,null,null,null,null,null,null,false,null);
    }
}
