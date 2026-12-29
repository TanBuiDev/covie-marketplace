package vn.covie.checkout.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.covie.checkout.model.FulfillmentMethod;
import vn.covie.promotions.application.DealService;

public record CheckoutPreviewResponse(String checkoutToken, Instant expiresAt, UUID merchantLocationId,
        long subtotal, Long shippingFee, Long total, long knownTotal, String currency,
        FulfillmentMethod fulfillmentMethod, DealService.Saving promotion, List<Line> items) {
    @io.swagger.v3.oas.annotations.media.Schema(name="CheckoutPreviewLine")
    public record Line(UUID locationVariantId,long quantity,long unitPrice,long lineTotal) {}

    public CheckoutPreviewResponse(String checkoutToken,Instant expiresAt,UUID merchantLocationId,long subtotal,
            Long shippingFee,Long total,long knownTotal,String currency,FulfillmentMethod fulfillmentMethod,
            DealService.Saving promotion) {
        this(checkoutToken,expiresAt,merchantLocationId,subtotal,shippingFee,total,knownTotal,currency,fulfillmentMethod,
                promotion,List.of());
    }
    public CheckoutPreviewResponse(String checkoutToken,Instant expiresAt,UUID merchantLocationId,long subtotal,
            Long shippingFee,Long total,long knownTotal,String currency,FulfillmentMethod fulfillmentMethod) {
        this(checkoutToken,expiresAt,merchantLocationId,subtotal,shippingFee,total,knownTotal,currency,fulfillmentMethod,null);
    }
}
