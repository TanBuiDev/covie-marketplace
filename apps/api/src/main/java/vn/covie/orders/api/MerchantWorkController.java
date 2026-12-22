package vn.covie.orders.api;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.merchants.security.MerchantCapability;
import vn.covie.needs.api.dto.MerchantNeedMatchResponse;
import vn.covie.needs.application.NeedMatchingService;
import vn.covie.orders.application.OrderActionContext;
import vn.covie.orders.application.OrderAllowedActionService;
import vn.covie.orders.model.OrderAction;
import vn.covie.orders.model.OrderStatus;
import vn.covie.orders.model.OrderType;
import vn.covie.orders.model.ProductFulfillmentMethod;
import vn.covie.orders.security.OrderActorType;
import vn.covie.shared.time.AppClock;

@RestController
public class MerchantWorkController {
    private final MerchantAccessPolicy access;
    private final OrderAllowedActionService actions;
    private final NamedParameterJdbcTemplate jdbc;
    private final NeedMatchingService matching;
    private final AppClock clock;

    public MerchantWorkController(MerchantAccessPolicy access, OrderAllowedActionService actions,
            NamedParameterJdbcTemplate jdbc, NeedMatchingService matching, AppClock clock) {
        this.access = access;
        this.actions = actions;
        this.jdbc = jdbc;
        this.matching = matching;
        this.clock = clock;
    }

    public record SellerWorkItem(UUID id, String title, String detail, String location,
            UUID locationId, Instant since, String action, Long available) {}

    @GetMapping("/api/v1/merchants/{merchantId}/work-items")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<SellerWorkItem> list(@PathVariable UUID merchantId) {
        access.require(merchantId, MerchantCapability.PROCESS_ORDERS);
        access.require(merchantId, MerchantCapability.MANAGE_LOCATION_OFFER);
        access.require(merchantId, MerchantCapability.RESPOND_TO_NEEDS);
        var restricted = access.readableOrderLocations(merchantId);
        var params = new MapSqlParameterSource("merchant", merchantId).addValue("locations", restricted);
        String scope = restricted.isEmpty() ? "" : " and ml.id in (:locations)";
        Instant now = clock.now();
        List<SellerWorkItem> work = new ArrayList<>();
        jdbc.query("""
                select o.id, o.order_code, o.order_type, o.status, ml.id location_id, ml.name,
                       o.created_at, o.confirmed_at, o.confirmation_expires_at,
                       f.fulfillment_method, f.out_for_delivery_at
                from orders o join merchant_locations ml on ml.id = o.merchant_location_id
                left join product_fulfillments f on f.order_id = o.id
                where o.merchant_profile_id = :merchant
                  and o.status in ('PENDING_CONFIRMATION', 'CONFIRMED', 'OUT_FOR_DELIVERY')
                """ + scope, params, rs -> {
            var type = OrderType.valueOf(rs.getString("order_type"));
            var status = OrderStatus.valueOf(rs.getString("status"));
            var method = rs.getString("fulfillment_method");
            var expires = rs.getTimestamp("confirmation_expires_at");
            var allowed = actions.allowedActions(new OrderActionContext(OrderActorType.MERCHANT, type, status,
                    method == null ? null : ProductFulfillmentMethod.valueOf(method),
                    expires == null ? null : expires.toInstant(), null, now));
            for (OrderAction action : List.of(OrderAction.CONFIRM, OrderAction.MARK_READY_FOR_PICKUP,
                    OrderAction.MARK_OUT_FOR_DELIVERY, OrderAction.MARK_SERVICE_PERFORMED, OrderAction.MARK_DELIVERED)) {
                if (!allowed.contains(action)) continue;
                String anchor = switch (status) {
                    case PENDING_CONFIRMATION -> "created_at";
                    case OUT_FOR_DELIVERY -> "out_for_delivery_at";
                    default -> "confirmed_at";
                };
                var since = rs.getTimestamp(anchor);
                work.add(new SellerWorkItem(rs.getObject("id", UUID.class), rs.getString("order_code"),
                        type == OrderType.SERVICE ? "SERVICE" : method, rs.getString("name"),
                        rs.getObject("location_id", UUID.class), since == null ? null : since.toInstant(),
                        action.name(), null));
                break;
            }
        });
        work.addAll(jdbc.query("""
                select sc.id, sc.case_code, sc.order_code, sc.subject, sc.created_at, ml.id location_id, ml.name
                from support_cases sc join merchant_locations ml on ml.id = sc.merchant_location_id
                where sc.merchant_profile_id = :merchant and sc.status in ('OPEN', 'WAITING_SELLER')
                """ + scope, params, (rs, row) -> new SellerWorkItem(rs.getObject("id", UUID.class),
                rs.getString("order_code"), rs.getString("case_code") + " · " + rs.getString("subject"),
                rs.getString("name"), rs.getObject("location_id", UUID.class),
                rs.getTimestamp("created_at").toInstant(), "RESPOND", null)));
        work.addAll(jdbc.query("""
                select lv.id, ci.name item, v.variant_name, ml.id location_id, ml.name,
                       ib.stock_on_hand - ib.reserved_quantity available
                from location_variants lv join merchant_locations ml on ml.id = lv.merchant_location_id
                join variants v on v.id = lv.variant_id join catalog_items ci on ci.id = v.catalog_item_id
                join inventory_balances ib on ib.location_variant_id = lv.id
                where ml.merchant_profile_id = :merchant and ml.deleted_at is null and lv.deleted_at is null
                  and v.deleted_at is null and ci.deleted_at is null and ci.listing_status <> 'ARCHIVED'
                  and lv.inventory_mode = 'TRACKED' and ib.stock_on_hand - ib.reserved_quantity <= 5
                """ + scope, params, (rs, row) -> new SellerWorkItem(rs.getObject("id", UUID.class),
                rs.getString("item"), rs.getString("variant_name"), rs.getString("name"),
                rs.getObject("location_id", UUID.class), null, "STOCK_IN", rs.getLong("available"))));
        addQuotes(merchantId, work);
        return work;
    }

    private void addQuotes(UUID merchantId, List<SellerWorkItem> work) {
        String cursor = null;
        do {
            var page = matching.discover(merchantId, null, 50, cursor);
            var waiting = page.items().stream().filter(item -> !item.alreadyResponded()).toList();
            if (!waiting.isEmpty()) {
                var ids = waiting.stream().map(MerchantNeedMatchResponse::need).map(n -> n.id()).toList();
                var created = new java.util.HashMap<UUID, Instant>();
                jdbc.query("select id, created_at from need_requests where id in (:ids)",
                        new MapSqlParameterSource("ids", ids), rs -> {
                            created.put(rs.getObject("id", UUID.class), rs.getTimestamp("created_at").toInstant());
                        });
                for (var match : waiting) {
                    var need = match.need();
                    var branch = match.resolvedLocation();
                    work.add(new SellerWorkItem(need.id(), need.title(), need.description(), branch.name(),
                            branch.id(), created.get(need.id()), "QUOTE", null));
                }
            }
            cursor = page.nextCursor();
        } while (cursor != null);
    }
}
