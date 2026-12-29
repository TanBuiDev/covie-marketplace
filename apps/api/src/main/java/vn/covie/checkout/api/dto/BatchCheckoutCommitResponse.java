package vn.covie.checkout.api.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.covie.orders.model.OrderStatus;

public record BatchCheckoutCommitResponse(List<Order> orders) {
    public record Order(UUID cartId, UUID id, String orderCode, OrderStatus status, Instant createdAt) {}
}
