package vn.covie.checkout.application;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.cart.persistence.CartRepository;
import vn.covie.checkout.api.dto.*;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/** One transaction across independent shop/location carts. Never dispatch payment or
 * notifications inline. Existing checkout writes, reservations and outbox participate
 * in the outer transaction. Canonically order physical locations across buyers. */
@Service
public class BatchCheckoutService {
    private final CheckoutCommitService commits;
    private final CartRepository carts;

    public BatchCheckoutService(CheckoutCommitService commits, CartRepository carts) {
        this.commits=commits; this.carts=carts;
    }

    @Transactional
    public BatchCheckoutCommitResponse commit(UUID user, BatchCheckoutCommitRequest request) {
        var groups = request.groups();
        if (groups==null || groups.isEmpty() || groups.size()>20) throw invalid("Select 1 to 20 carts.");
        Set<UUID> cartIds=new HashSet<>();
        Set<String> tokens=new HashSet<>();
        for (var g:groups) {
            if (g==null || g.cartId()==null || g.checkoutToken()==null || g.checkoutToken().isBlank()
                    || !cartIds.add(g.cartId()) || !tokens.add(g.checkoutToken()))
                throw invalid("Carts and checkout tokens must be distinct.");
        }
        var ordering = new ArrayList<OrderedGroup>();
        for (int i=0;i<groups.size();i++) {
            var group = groups.get(i);
            var cart=carts.findGroupByUser(group.cartId(), user).orElse(null);
            if (cart==null) throw groupError(new ApiException(ErrorCode.CHECKOUT_CHANGED,HttpStatus.CONFLICT,
                    "Cart is no longer available."), group.cartId(), i);
            ordering.add(new OrderedGroup(i,group,cart.getLocationId(),cart.getType().name()));
        }
        ordering.sort(Comparator.comparing(OrderedGroup::location).thenComparing(OrderedGroup::type)
                .thenComparing(o -> o.group().cartId()));
        var result = new BatchCheckoutCommitResponse.Order[groups.size()];
        for (var ordered : ordering) {
            var group=ordered.group();
            try {
                var order=commits.commitCartGroup(user, group.cartId(),group.checkoutToken(),
                        group.appointmentStart(),group.buyerNote());
                result[ordered.index()]=new BatchCheckoutCommitResponse.Order(group.cartId(),order.id(),
                        order.orderCode(),order.status(),order.createdAt());
            } catch (ApiException error) {
                throw groupError(error,group.cartId(),ordered.index());
            }
        }
        return new BatchCheckoutCommitResponse(List.of(result));
    }

    private static ApiException groupError(ApiException error, UUID cartId, int index) {
        var details = new LinkedHashMap<>(error.details());
        details.put("cartId",cartId);
        details.put("groupIndex",index);
        return new ApiException(error.code(),error.status(),error.getMessage(),details);
    }
    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.CHECKOUT_SOURCE_INVALID,HttpStatus.UNPROCESSABLE_ENTITY,message);
    }
    private record OrderedGroup(int index, BatchCheckoutCommitRequest.Group group, UUID location, String type) {}
}
