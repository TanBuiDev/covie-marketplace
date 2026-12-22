package vn.covie.checkout.api.dto; import java.time.Instant; import java.util.UUID; import vn.covie.checkout.model.*; public record CheckoutPreviewResponse(String checkoutToken,Instant expiresAt,UUID merchantLocationId,long subtotal,Long shippingFee,Long total,long knownTotal,String currency,FulfillmentMethod fulfillmentMethod, vn.covie.promotions.application.DealService.Saving promotion) {
    public CheckoutPreviewResponse(String checkoutToken,Instant expiresAt,UUID merchantLocationId,long subtotal,Long shippingFee,Long total,long knownTotal,String currency,FulfillmentMethod fulfillmentMethod) {
        this(checkoutToken, expiresAt, merchantLocationId, subtotal, shippingFee, total, knownTotal, currency, fulfillmentMethod, null);
    }
}
