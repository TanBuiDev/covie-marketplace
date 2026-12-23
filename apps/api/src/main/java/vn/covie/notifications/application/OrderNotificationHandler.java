package vn.covie.notifications.application; import java.util.*; import org.springframework.stereotype.Component; import vn.covie.notifications.model.NotificationType; import vn.covie.orders.model.*; import vn.covie.orders.persistence.OrderRepository; import vn.covie.outbox.application.*; import vn.covie.realtime.SseSignal;
@Component public class OrderNotificationHandler implements OutboxEventHandler {private final OrderRepository orders;private final MerchantNotificationRecipientResolver recipients;private final NotificationService notifications;public OrderNotificationHandler(OrderRepository o,MerchantNotificationRecipientResolver r,NotificationService n){orders=o;recipients=r;notifications=n;}public boolean supports(String type){return Set.of("ORDER_CREATED","ORDER_CONFIRMED","ORDER_REJECTED","ORDER_EXPIRED","ORDER_CANCELLED","ORDER_CANCELLATION_REQUESTED","ORDER_CANCELLATION_RESPONDED","ORDER_FULFILLMENT_UPDATED","ORDER_ISSUE_REPORTED","ORDER_COMPLETED","ORDER_CLOSED_WITH_ISSUE").contains(type);}
    @Override
    public List<SseSignal> handle(OutboxEventContext event) {
        OrderEntity order = orders.findById(event.aggregateId()).orElseThrow();
        NotificationType type = notificationType(event.eventType());
        Set<UUID> targets = targets(event.eventType(), order);
        OrderStatus atEvent = statusAtEvent(event);
        List<SseSignal> signals = new ArrayList<>();
        for (UUID user : targets) {
            Map<String, Object> base = Map.of(
                    "orderId", order.getId().toString(),
                    "orderCode", order.getOrderCode(),
                    "seller", !user.equals(order.getBuyerUserId()));
            var inbox = new HashMap<>(base);
            if (atEvent != null) inbox.put("status", atEvent.name());
            var result = notifications.createFromOutbox(event.eventId(), user, type, "Order update",
                    "Your order status has changed.", "ORDER", order.getId(), Map.copyOf(inbox));
            if (result.created()) {
                signals.add(new SseSignal(user, "notification.created",
                        Map.of("notificationId", result.notificationId().toString())));
            }
            // This is a live order update, not a historical notification.
            var live = new HashMap<>(base);
            live.put("status", order.getStatus().name());
            signals.add(new SseSignal(user, "order.updated", Map.copyOf(live)));
        }
        return signals;
    }

    private static OrderStatus statusAtEvent(OutboxEventContext event) {
        // Checkout always creates a pending order; its event does not include a status.
        if ("ORDER_CREATED".equals(event.eventType())) return OrderStatus.PENDING_CONFIRMATION;
        var status = event.payload() == null ? null : event.payload().get("status");
        if (status == null || !status.isTextual()) return null;
        try {
            return OrderStatus.valueOf(status.textValue());
        } catch (IllegalArgumentException unrecognized) {
            // Legacy/unknown snapshot: keep the notice but never invent its historical status.
            return null;
        }
    }

    private Set<UUID> targets(String event,OrderEntity order){Set<UUID> merchant=recipients.processorsForLocation(order.getMerchantProfileId(),order.getMerchantLocationId());return switch(event){case "ORDER_CREATED","ORDER_CANCELLATION_REQUESTED","ORDER_ISSUE_REPORTED"->merchant;case "ORDER_CONFIRMED","ORDER_REJECTED","ORDER_EXPIRED","ORDER_CANCELLATION_RESPONDED","ORDER_FULFILLMENT_UPDATED"->Set.of(order.getBuyerUserId());case "ORDER_COMPLETED","ORDER_CLOSED_WITH_ISSUE"->{Set<UUID> all=new HashSet<>(merchant);all.add(order.getBuyerUserId());yield Set.copyOf(all);}case "ORDER_CANCELLED"->switch(order.getStatus()){case CANCELLED_BY_SELLER_AFTER_CONFIRMATION->Set.of(order.getBuyerUserId());default->merchant;};default->Set.of();};}private static NotificationType notificationType(String event){return switch(event){case "ORDER_CREATED"->NotificationType.ORDER_NEW;case "ORDER_CONFIRMED"->NotificationType.ORDER_CONFIRMED;case "ORDER_REJECTED"->NotificationType.ORDER_REJECTED;case "ORDER_EXPIRED"->NotificationType.ORDER_EXPIRED;case "ORDER_CANCELLED"->NotificationType.ORDER_CANCELLED;case "ORDER_CANCELLATION_REQUESTED"->NotificationType.ORDER_CANCELLATION_REQUESTED;case "ORDER_CANCELLATION_RESPONDED"->NotificationType.ORDER_CANCELLATION_RESPONDED;case "ORDER_FULFILLMENT_UPDATED"->NotificationType.ORDER_FULFILLMENT_UPDATED;case "ORDER_ISSUE_REPORTED"->NotificationType.ORDER_ISSUE_REPORTED;case "ORDER_COMPLETED"->NotificationType.ORDER_COMPLETED;case "ORDER_CLOSED_WITH_ISSUE"->NotificationType.ORDER_CLOSED_WITH_ISSUE;default->throw new IllegalArgumentException("Unsupported order event: "+event);};}}
