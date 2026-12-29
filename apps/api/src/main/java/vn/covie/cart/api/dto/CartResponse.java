package vn.covie.cart.api.dto;

import java.util.*;
import vn.covie.cart.model.CartType;

public record CartResponse(UUID id, UUID merchantLocationId, CartType cartType, long version,
        List<CartItemResponse> items, UUID merchantId, String merchantName, String locationName,
        boolean pickupEnabled, boolean sellerDeliveryEnabled, boolean serviceEnabled,
        Long minimumDeliveryOrder) {
    public CartResponse(UUID id,UUID merchantLocationId,CartType type,long version,List<CartItemResponse> items) {
        this(id,merchantLocationId,type,version,items,null,null,null,false,false,false,null);
    }
}
