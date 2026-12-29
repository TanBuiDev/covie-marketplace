package vn.covie.checkout.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;import java.util.List;import java.util.Map;import java.util.UUID;
import org.springframework.http.HttpStatus;import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.Transactional;
import vn.covie.cart.model.CartEntity;import vn.covie.cart.persistence.CartItemRepository;import vn.covie.cart.persistence.CartRepository;
import vn.covie.checkout.api.dto.CheckoutPreviewRequest;import vn.covie.checkout.api.dto.OrderCreatedResponse;
import vn.covie.inventory.application.InventoryLockService;import vn.covie.inventory.application.InventoryReservationService;import vn.covie.inventory.application.ReservationLine;import vn.covie.inventory.model.InventoryBalanceEntity;
import vn.covie.orders.application.OrderCreationService;import vn.covie.shared.outbox.OutboxEventIntent;import vn.covie.shared.outbox.OutboxEventWriter;import vn.covie.shared.time.AppClock;import vn.covie.shared.web.ApiException;import vn.covie.shared.web.ErrorCode;

@Service public class CheckoutCommitService {
    @org.springframework.beans.factory.annotation.Autowired
    private vn.covie.promotions.application.DealService deals;
    private final CheckoutSessionService sessions;private final CheckoutPreviewService previews;private final CheckoutComparisonService comparison;private final OrderCreationService orders;private final InventoryLockService inventoryLocks;private final InventoryReservationService reservations;private final OutboxEventWriter outbox;private final ObjectMapper mapper;private final AppClock clock;private final CartRepository carts;private final CartItemRepository cartItems;private final CheckoutCommitHook hook;
    public CheckoutCommitService(CheckoutSessionService sessions,CheckoutPreviewService previews,CheckoutComparisonService comparison,OrderCreationService orders,InventoryLockService inventoryLocks,InventoryReservationService reservations,OutboxEventWriter outbox,ObjectMapper mapper,AppClock clock,CartRepository carts,CartItemRepository cartItems,CheckoutCommitHook hook){this.sessions=sessions;this.previews=previews;this.comparison=comparison;this.orders=orders;this.inventoryLocks=inventoryLocks;this.reservations=reservations;this.outbox=outbox;this.mapper=mapper;this.clock=clock;this.carts=carts;this.cartItems=cartItems;this.hook=hook;}
    @org.springframework.beans.factory.annotation.Autowired
    private vn.covie.appointments.AppointmentService appointments;

    @Transactional public OrderCreatedResponse commit(UUID userId,String checkoutToken){
        return commit(userId, checkoutToken, null);
    }
    @Transactional public OrderCreatedResponse commit(UUID userId,String checkoutToken,Instant appointmentStart){
        return commitInternal(userId,checkoutToken,appointmentStart,null,null);
    }
    @Transactional public OrderCreatedResponse commit(UUID userId,String checkoutToken,Instant appointmentStart,String buyerNote){
        return commitInternal(userId,checkoutToken,appointmentStart,null,buyerNote);
    }
    @Transactional public OrderCreatedResponse commitCartGroup(UUID userId,UUID cartId,String checkoutToken,Instant appointmentStart,String buyerNote){
        return commitInternal(userId,checkoutToken,appointmentStart,cartId,buyerNote);
    }
    private OrderCreatedResponse commitInternal(UUID userId,String checkoutToken,Instant appointmentStart,UUID requiredCartId,String buyerNote){
        var session=sessions.lock(checkoutToken,userId);
        if(requiredCartId!=null&&(session.getSourceType()!=vn.covie.checkout.model.CheckoutSourceType.CART
                ||!requiredCartId.toString().equals(session.getSourceContext().path("cartId").asText())))
            throw checkoutChanged("Checkout token does not match the selected cart.");
        String note=buyerNote==null||buyerNote.isBlank()?null:buyerNote.strip();
        if(note!=null&&note.length()>500)throw new ApiException(ErrorCode.CHECKOUT_SOURCE_INVALID,HttpStatus.UNPROCESSABLE_ENTITY,"Order note is too long.");
        CheckoutPreviewRequest request;CheckoutComparableSnapshot accepted;try{request=mapper.treeToValue(session.getRequestSnapshot(),CheckoutPreviewRequest.class);accepted=mapper.treeToValue(session.getPreviewSnapshot(),CheckoutComparableSnapshot.class);}catch(Exception exception){throw new ApiException(ErrorCode.CHECKOUT_SESSION_INVALID,HttpStatus.CONFLICT,"Checkout session is invalid.");}CartEntity cart=lockCartIfRequired(userId,session);previews.lockSourceForCommit(userId,request);CheckoutRevalidation initial=revalidateTradingForCommit(userId,request,null);Map<UUID,InventoryBalanceEntity> lockedBalances=lockTrackedBalances(initial);CheckoutRevalidation revalidated=revalidateTradingForCommit(userId,request,lockedBalances);List<CheckoutChange> changes=comparison.compare(accepted,revalidated.comparableSnapshot());if(!changes.isEmpty())throw new ApiException(ErrorCode.CHECKOUT_CHANGED,HttpStatus.CONFLICT,"Checkout has changed.",Map.of("changes",changes));var created=note==null?orders.createPending(revalidated.checkout()):orders.createPending(revalidated.checkout(),note);
        var promotion=revalidated.comparableSnapshot().promotion();
        if(promotion!=null)deals.record(created.id(),revalidated.checkout().candidate().merchantProfileId(),promotion);
        if(request.fulfillmentMethod()==vn.covie.checkout.model.FulfillmentMethod.SERVICE){
            appointments.reserve(created.id(),appointmentStart);
        } else if(appointmentStart!=null) throw checkoutChanged("Chỉ đơn dịch vụ mới được đặt lịch.");
        reserveTrackedItems(userId,revalidated,created,lockedBalances);outbox.append(new OutboxEventIntent("ORDER_CREATED","ORDER",created.id(),Map.of("orderId",created.id(),"orderCode",created.orderCode())));hook.afterOrderCreated(created);Instant now=clock.now();session.consume(now);if(cart!=null){consumeSelectedRows(cart,request,now);}return new OrderCreatedResponse(created.id(),created.orderCode(),vn.covie.orders.model.OrderStatus.PENDING_CONFIRMATION,now);}
    private void consumeSelectedRows(CartEntity cart,CheckoutPreviewRequest request,Instant now){
        var selected=request.source()==null?null:request.source().cartItemIds();
        if(selected==null){cartItems.deleteAllByCartId(cart.getId());cart.checkOut(now);return;}
        var all=cartItems.findByCartIdOrderByAddedAtAsc(cart.getId());
        var selectedIds=new java.util.HashSet<>(selected);
        var purchased=all.stream().filter(line->selectedIds.contains(line.getId())).toList();
        if(purchased.size()!=selectedIds.size()||purchased.isEmpty())throw checkoutChanged("Selected cart items have changed.");
        cartItems.deleteAll(purchased);
        if(purchased.size()==all.size())cart.checkOut(now);
        else cart.touch(now);
        // Flush the deletion and cart version change within the checkout transaction.
        carts.saveAndFlush(cart);
    }
    private CartEntity lockCartIfRequired(UUID userId,vn.covie.checkout.model.CheckoutSessionEntity session){if(session.getSourceType()!=vn.covie.checkout.model.CheckoutSourceType.CART)return null;UUID cartId;try{cartId=UUID.fromString(session.getSourceContext().required("cartId").asText());}catch(RuntimeException exception){throw checkoutChanged("Cart is no longer available.");}CartEntity cart=carts.findActiveByIdAndUserIdForUpdate(cartId,userId).orElseThrow(()->checkoutChanged("Cart is no longer available."));if(session.getCartVersion()==null||session.getCartVersion()!=cart.getVersion())throw checkoutChanged("Cart has changed.");return cart;}
    private CheckoutRevalidation revalidateTradingForCommit(UUID userId,CheckoutPreviewRequest request,Map<UUID,InventoryBalanceEntity> balances) {
        try { return balances == null ? previews.revalidate(userId,request) : previews.revalidate(userId,request,balances); }
        catch (ApiException exception) {
            if (exception.code()==ErrorCode.OFFER_NOT_AVAILABLE || exception.code()==ErrorCode.CHECKOUT_LOCATION_UNAVAILABLE)
                throw checkoutChanged("Merchant or location availability has changed.");
            throw exception;
        }
    }
    private static ApiException checkoutChanged(String message){return new ApiException(ErrorCode.CHECKOUT_CHANGED,HttpStatus.CONFLICT,message);}
    private Map<UUID,InventoryBalanceEntity> lockTrackedBalances(CheckoutRevalidation revalidated){if(revalidated.trackedOfferIds().isEmpty())return Map.of();return inventoryLocks.lockTrackedBalances(revalidated.trackedOfferIds()).stream().collect(java.util.stream.Collectors.toMap(InventoryBalanceEntity::getLocationVariantId,balance->balance));}
    private void reserveTrackedItems(UUID userId,CheckoutRevalidation revalidated,vn.covie.orders.application.CreatedOrder created,Map<UUID,InventoryBalanceEntity> lockedBalances){if(revalidated.trackedOfferIds().isEmpty())return;List<ReservationLine> lines=revalidated.checkout().items().stream().filter(item->revalidated.trackedOfferIds().contains(item.candidateItem().locationVariantId())).map(item->new ReservationLine(item.candidateItem().locationVariantId(),created.id(),created.orderItemIdsByLocationVariant().get(item.candidateItem().locationVariantId()),item.candidateItem().quantity())).toList();reservations.reserve(lines,lockedBalances,userId);}
}
