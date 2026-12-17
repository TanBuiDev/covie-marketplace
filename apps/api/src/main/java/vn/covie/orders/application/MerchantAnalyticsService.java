package vn.covie.orders.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.orders.api.dto.MerchantAnalyticsOverviewResponse;
import vn.covie.orders.api.dto.MerchantAnalyticsOverviewResponse.DailyMetricBucket;
import vn.covie.orders.api.dto.MerchantAnalyticsOverviewResponse.RecentOrderSummary;
import vn.covie.orders.api.dto.MerchantAnalyticsOverviewResponse.StatusBreakdownItem;
import vn.covie.orders.model.OrderStatus;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/**
 * Merchant-scoped operational analytics and synchronized CSV export.
 * Uses the exact same GMV validity definition and Asia/Ho_Chi_Minh daily bucketing
 * as AdminAnalyticsService / AdminOperationalReportService.
 */
@Service
public class MerchantAnalyticsService {
    public static final String METRIC_VERSION = "v1";
    public static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<Integer> ALLOWED_DAYS = Set.of(7, 30, 90);
    private static final int MAX_CSV_ROWS = 10_000;

    public static final Set<String> EXCLUDED_FROM_VALID_VALUE = Set.of(
            OrderStatus.EXPIRED.name(),
            OrderStatus.REJECTED_BY_SELLER.name(),
            OrderStatus.CANCELLED_BEFORE_CONFIRMATION.name(),
            OrderStatus.CANCELLED_BY_BUYER_AFTER_CONFIRMATION.name(),
            OrderStatus.CANCELLED_BY_SELLER_AFTER_CONFIRMATION.name()
    );

    private static final String VALID_VALUE_CASE_SQL = """
            case
              when o.status not in (
                'EXPIRED',
                'REJECTED_BY_SELLER',
                'CANCELLED_BEFORE_CONFIRMATION',
                'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
                'CANCELLED_BY_SELLER_AFTER_CONFIRMATION'
              ) then coalesce(o.total_amount, o.known_total)
              else 0
            end
            """;

    private static final String VALID_PREDICATE_SQL = """
            o.status not in (
              'EXPIRED',
              'REJECTED_BY_SELLER',
              'CANCELLED_BEFORE_CONFIRMATION',
              'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
              'CANCELLED_BY_SELLER_AFTER_CONFIRMATION'
            )
            """;

    private static final String ISSUE_PREDICATE_SQL = """
            o.status in (
              'DELIVERY_ISSUE_REPORTED',
              'SERVICE_ISSUE_REPORTED',
              'BUYER_NO_SHOW',
              'NO_SHOW_CONTESTED',
              'CLOSED_WITH_ISSUE'
            )
            """;

    private final JdbcTemplate jdbc;
    private final MerchantAccessPolicy access;
    private final AppClock clock;

    public MerchantAnalyticsService(JdbcTemplate jdbc, MerchantAccessPolicy access, AppClock clock) {
        this.jdbc = jdbc;
        this.access = access;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public MerchantAnalyticsOverviewResponse overview(UUID merchantId, int days, String statusParam) {
        Set<UUID> restrictedLocations = access.readableOrderLocations(merchantId);
        FilterSpec filter = buildFilter(merchantId, restrictedLocations, days, statusParam);

        long totalAllTime = queryAllTimeOrdersCount(merchantId, restrictedLocations);
        PeriodAggregate agg = queryPeriodAggregate(filter);
        SnapshotCounts snaps = querySnapshotCounts(merchantId, restrictedLocations);
        List<DailyMetricBucket> dailySeries = queryDailySeries(filter);
        List<StatusBreakdownItem> statusBreakdown = queryStatusBreakdown(filter);
        List<RecentOrderSummary> recentOrders = queryRecentOrders(merchantId, restrictedLocations);

        return new MerchantAnalyticsOverviewResponse(
                METRIC_VERSION,
                DISPLAY_ZONE.getId(),
                filter.days(),
                filter.status() == null ? "ALL" : filter.status(),
                filter.fromUtc(),
                filter.toExclusiveUtc(),
                filter.generatedAt(),
                "COMPLETE",
                !restrictedLocations.isEmpty(),
                totalAllTime,
                agg.ordersInPeriod(),
                agg.validOrdersInPeriod(),
                agg.completedOrdersInPeriod(),
                agg.excludedOrdersInPeriod(),
                agg.issueOrdersInPeriod(),
                agg.negotiatedShippingOrdersInPeriod(),
                agg.validOrderValueVnd(),
                agg.completedOrderValueVnd(),
                0L,
                0L,
                snaps.activeCatalogItemsCount(),
                snaps.totalCatalogItemsCount(),
                snaps.activeLocationsCount(),
                snaps.lowStockCount(),
                dailySeries,
                statusBreakdown,
                recentOrders
        );
    }

    @Transactional(readOnly = true)
    public String exportCsv(UUID merchantId, int days, String statusParam) {
        Set<UUID> restrictedLocations = access.readableOrderLocations(merchantId);
        FilterSpec filter = buildFilter(merchantId, restrictedLocations, days, statusParam);

        StringBuilder sql = new StringBuilder("""
                select
                  o.order_code,
                  o.status,
                  o.order_type,
                  o.subtotal,
                  o.known_total,
                  o.total_amount,
                  o.shipping_fee_type,
                  o.created_at
                from orders o
                where o.merchant_profile_id = ?
                  and o.created_at >= ?
                  and o.created_at < ?
                """);
        List<Object> params = new ArrayList<>();
        params.add(filter.merchantId());
        params.add(Timestamp.from(filter.fromUtc()));
        params.add(Timestamp.from(filter.toExclusiveUtc()));
        appendLocationAndStatusClauses(sql, params, filter);
        sql.append(" order by o.created_at desc, o.id desc limit ").append(MAX_CSV_ROWS);

        StringBuilder sb = new StringBuilder();
        sb.append("order_code,status,order_type,subtotal_vnd,known_value_vnd,total_amount_vnd,shipping_fee_type,negotiated_shipping_pending,included_in_valid_value,created_at\n");

        jdbc.query(sql.toString(), rs -> {
            String orderCode = rs.getString("order_code");
            String st = rs.getString("status");
            String orderType = rs.getString("order_type");
            long subtotal = rs.getLong("subtotal");
            long knownTotal = rs.getLong("known_total");
            Long totalAmount = rs.getObject("total_amount", Long.class);
            String shippingType = rs.getString("shipping_fee_type");
            boolean negotiatedPending = "NEGOTIATED".equals(shippingType) && totalAmount == null;
            boolean included = !EXCLUDED_FROM_VALID_VALUE.contains(st);
            Instant createdAt = rs.getTimestamp("created_at").toInstant();

            sb.append(csvCell(orderCode)).append(',')
                    .append(csvCell(st)).append(',')
                    .append(csvCell(orderType)).append(',')
                    .append(subtotal).append(',')
                    .append(totalAmount != null ? totalAmount : knownTotal).append(',')
                    .append(totalAmount == null ? "" : totalAmount).append(',')
                    .append(csvCell(shippingType == null ? "" : shippingType)).append(',')
                    .append(negotiatedPending).append(',')
                    .append(included).append(',')
                    .append(csvCell(createdAt.toString())).append('\n');
        }, params.toArray());

        return sb.toString();
    }

    private FilterSpec buildFilter(UUID merchantId, Set<UUID> restrictedLocations, int days, String statusParam) {
        if (!ALLOWED_DAYS.contains(days)) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Khoảng thời gian chỉ hỗ trợ 7, 30 hoặc 90 ngày."
            );
        }
        String normalizedStatus = null;
        if (statusParam != null && !statusParam.isBlank() && !"ALL".equalsIgnoreCase(statusParam.trim())) {
            String candidate = statusParam.trim().toUpperCase(Locale.ROOT);
            try {
                OrderStatus.valueOf(candidate);
                normalizedStatus = candidate;
            } catch (IllegalArgumentException ex) {
                throw new ApiException(
                        ErrorCode.VALIDATION_FAILED,
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        "Trạng thái đơn hàng không hợp lệ: " + candidate
                );
            }
        }

        Instant now = clock.now();
        LocalDate todayLocal = now.atZone(DISPLAY_ZONE).toLocalDate();
        LocalDate toExclusiveLocal = todayLocal.plusDays(1);
        LocalDate fromLocal = toExclusiveLocal.minusDays(days);

        Instant fromUtc = fromLocal.atStartOfDay(DISPLAY_ZONE).toInstant();
        Instant toExclusiveUtc = toExclusiveLocal.atStartOfDay(DISPLAY_ZONE).toInstant();

        return new FilterSpec(
                merchantId,
                restrictedLocations,
                days,
                normalizedStatus,
                fromLocal,
                fromUtc,
                toExclusiveUtc,
                now
        );
    }

    private void appendLocationClause(StringBuilder sql, List<Object> params, Set<UUID> restrictedLocations, String alias) {
        if (!restrictedLocations.isEmpty()) {
            String placeholders = restrictedLocations.stream().map(id -> "?").collect(Collectors.joining(","));
            sql.append(" and ").append(alias).append(".merchant_location_id in (").append(placeholders).append(")");
            params.addAll(restrictedLocations);
        }
    }

    private void appendLocationAndStatusClauses(StringBuilder sql, List<Object> params, FilterSpec filter) {
        appendLocationClause(sql, params, filter.restrictedLocations(), "o");
        if (filter.status() != null) {
            sql.append(" and o.status = ?");
            params.add(filter.status());
        }
    }

    private long queryAllTimeOrdersCount(UUID merchantId, Set<UUID> restrictedLocations) {
        StringBuilder sql = new StringBuilder("select count(*) from orders o where o.merchant_profile_id = ?");
        List<Object> params = new ArrayList<>();
        params.add(merchantId);
        appendLocationClause(sql, params, restrictedLocations, "o");
        Long count = jdbc.queryForObject(sql.toString(), Long.class, params.toArray());
        return count == null ? 0L : count;
    }

    private PeriodAggregate queryPeriodAggregate(FilterSpec filter) {
        StringBuilder sql = new StringBuilder("""
                select
                  count(*) as orders_in_period,
                  count(*) filter (where %s) as valid_orders_in_period,
                  count(*) filter (where o.status = 'COMPLETED') as completed_orders_in_period,
                  count(*) filter (where not (%s)) as excluded_orders_in_period,
                  count(*) filter (where %s) as issue_orders_in_period,
                  count(*) filter (where (%s) and o.shipping_fee_type = 'NEGOTIATED' and o.total_amount is null) as negotiated_orders_in_period,
                  coalesce(sum(%s), 0) as valid_order_value_vnd,
                  coalesce(sum(case when o.status = 'COMPLETED' then coalesce(o.total_amount, o.known_total) else 0 end), 0) as completed_order_value_vnd
                from orders o
                where o.merchant_profile_id = ?
                  and o.created_at >= ?
                  and o.created_at < ?
                """.formatted(
                VALID_PREDICATE_SQL,
                VALID_PREDICATE_SQL,
                ISSUE_PREDICATE_SQL,
                VALID_PREDICATE_SQL,
                VALID_VALUE_CASE_SQL
        ));
        List<Object> params = new ArrayList<>();
        params.add(filter.merchantId());
        params.add(Timestamp.from(filter.fromUtc()));
        params.add(Timestamp.from(filter.toExclusiveUtc()));
        appendLocationAndStatusClauses(sql, params, filter);

        return jdbc.query(sql.toString(), rs -> {
            rs.next();
            return new PeriodAggregate(
                    rs.getLong("orders_in_period"),
                    rs.getLong("valid_orders_in_period"),
                    rs.getLong("completed_orders_in_period"),
                    rs.getLong("excluded_orders_in_period"),
                    rs.getLong("issue_orders_in_period"),
                    rs.getLong("negotiated_orders_in_period"),
                    rs.getLong("valid_order_value_vnd"),
                    rs.getLong("completed_order_value_vnd")
            );
        }, params.toArray());
    }

    private List<DailyMetricBucket> queryDailySeries(FilterSpec filter) {
        StringBuilder sql = new StringBuilder("""
                select
                  to_char(o.created_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') as day_key,
                  count(*) as orders_count,
                  count(*) filter (where %s) as valid_orders_count,
                  count(*) filter (where o.status = 'COMPLETED') as completed_orders_count,
                  count(*) filter (where (%s) and o.shipping_fee_type = 'NEGOTIATED' and o.total_amount is null) as negotiated_orders_count,
                  coalesce(sum(%s), 0) as valid_order_value_vnd
                from orders o
                where o.merchant_profile_id = ?
                  and o.created_at >= ?
                  and o.created_at < ?
                """.formatted(
                VALID_PREDICATE_SQL,
                VALID_PREDICATE_SQL,
                VALID_VALUE_CASE_SQL
        ));
        List<Object> params = new ArrayList<>();
        params.add(filter.merchantId());
        params.add(Timestamp.from(filter.fromUtc()));
        params.add(Timestamp.from(filter.toExclusiveUtc()));
        appendLocationAndStatusClauses(sql, params, filter);
        sql.append(" group by 1");

        Map<String, long[]> buckets = new HashMap<>();
        jdbc.query(sql.toString(), rs -> {
            buckets.put(
                    rs.getString("day_key"),
                    new long[]{
                            rs.getLong("orders_count"),
                            rs.getLong("valid_orders_count"),
                            rs.getLong("completed_orders_count"),
                            rs.getLong("negotiated_orders_count"),
                            rs.getLong("valid_order_value_vnd")
                    }
            );
        }, params.toArray());

        List<DailyMetricBucket> series = new ArrayList<>(filter.days());
        for (int i = 0; i < filter.days(); i++) {
            String key = filter.fromLocal().plusDays(i).toString();
            long[] row = buckets.getOrDefault(key, new long[]{0L, 0L, 0L, 0L, 0L});
            series.add(new DailyMetricBucket(key, row[0], row[1], row[2], row[3], row[4]));
        }
        return series;
    }

    private List<StatusBreakdownItem> queryStatusBreakdown(FilterSpec filter) {
        StringBuilder sql = new StringBuilder("""
                select
                  o.status,
                  count(*) as cnt,
                  coalesce(sum(%s), 0) as valid_value_vnd
                from orders o
                where o.merchant_profile_id = ?
                  and o.created_at >= ?
                  and o.created_at < ?
                """.formatted(VALID_VALUE_CASE_SQL));
        List<Object> params = new ArrayList<>();
        params.add(filter.merchantId());
        params.add(Timestamp.from(filter.fromUtc()));
        params.add(Timestamp.from(filter.toExclusiveUtc()));
        appendLocationAndStatusClauses(sql, params, filter);
        sql.append(" group by o.status order by cnt desc, o.status asc");

        List<Object[]> rows = jdbc.query(
                sql.toString(),
                (rs, rowNum) -> new Object[]{
                        rs.getString("status"),
                        rs.getLong("cnt"),
                        rs.getLong("valid_value_vnd")
                },
                params.toArray()
        );

        long total = rows.stream().mapToLong(r -> (Long) r[1]).sum();
        return rows.stream()
                .map(r -> {
                    long cnt = (Long) r[1];
                    double pct = total == 0 ? 0.0 : Math.round(((double) cnt / (double) total) * 1000.0) / 10.0;
                    return new StatusBreakdownItem((String) r[0], cnt, (Long) r[2], pct);
                })
                .toList();
    }

    private List<RecentOrderSummary> queryRecentOrders(UUID merchantId, Set<UUID> restrictedLocations) {
        StringBuilder sql = new StringBuilder("""
                select
                  o.id,
                  o.order_code,
                  o.order_type,
                  o.status,
                  coalesce(o.total_amount, o.known_total) as known_amount_vnd,
                  o.total_amount,
                  o.shipping_fee_type,
                  o.created_at
                from orders o
                where o.merchant_profile_id = ?
                """);
        List<Object> params = new ArrayList<>();
        params.add(merchantId);
        appendLocationClause(sql, params, restrictedLocations, "o");
        sql.append(" order by o.created_at desc, o.id desc limit 8");

        return jdbc.query(sql.toString(), (rs, rowNum) -> {
            Long totalAmount = rs.getObject("total_amount", Long.class);
            String shippingFeeType = rs.getString("shipping_fee_type");
            boolean negotiatedPending = "NEGOTIATED".equals(shippingFeeType) && totalAmount == null;
            return new RecentOrderSummary(
                    rs.getObject("id", UUID.class),
                    rs.getString("order_code"),
                    rs.getString("order_type"),
                    rs.getString("status"),
                    rs.getLong("known_amount_vnd"),
                    totalAmount,
                    shippingFeeType,
                    negotiatedPending,
                    rs.getTimestamp("created_at").toInstant()
            );
        }, params.toArray());
    }

    private SnapshotCounts querySnapshotCounts(UUID merchantId, Set<UUID> restrictedLocations) {
        Long activeCatalog = jdbc.queryForObject(
                """
                select count(*) from catalog_items
                where merchant_profile_id = ? and deleted_at is null and listing_status = 'ACTIVE'
                """,
                Long.class,
                merchantId
        );
        Long totalCatalog = jdbc.queryForObject(
                """
                select count(*) from catalog_items
                where merchant_profile_id = ? and deleted_at is null and listing_status <> 'ARCHIVED'
                """,
                Long.class,
                merchantId
        );

        StringBuilder locSql = new StringBuilder("""
                select count(*) from merchant_locations ml
                where ml.merchant_profile_id = ? and ml.deleted_at is null and ml.location_status = 'ACTIVE'
                """);
        List<Object> locParams = new ArrayList<>();
        locParams.add(merchantId);
        if (!restrictedLocations.isEmpty()) {
            String placeholders = restrictedLocations.stream().map(id -> "?").collect(Collectors.joining(","));
            locSql.append(" and ml.id in (").append(placeholders).append(")");
            locParams.addAll(restrictedLocations);
        }
        Long activeLocations = jdbc.queryForObject(locSql.toString(), Long.class, locParams.toArray());

        StringBuilder lowStockSql = new StringBuilder("""
                select count(*)
                from location_variants lv
                join merchant_locations ml on ml.id = lv.merchant_location_id
                join variants v on v.id = lv.variant_id
                join catalog_items ci on ci.id = v.catalog_item_id
                join inventory_balances ib on ib.location_variant_id = lv.id
                where ml.merchant_profile_id = ?
                  and ml.deleted_at is null
                  and lv.deleted_at is null
                  and v.deleted_at is null
                  and ci.deleted_at is null
                  and ci.listing_status <> 'ARCHIVED'
                  and lv.inventory_mode = 'TRACKED'
                  and (ib.stock_on_hand - ib.reserved_quantity) <= 5
                """);
        List<Object> lowParams = new ArrayList<>();
        lowParams.add(merchantId);
        appendLocationClause(lowStockSql, lowParams, restrictedLocations, "lv");
        Long lowStock = jdbc.queryForObject(lowStockSql.toString(), Long.class, lowParams.toArray());

        return new SnapshotCounts(
                activeCatalog == null ? 0L : activeCatalog,
                totalCatalog == null ? 0L : totalCatalog,
                activeLocations == null ? 0L : activeLocations,
                lowStock == null ? 0L : lowStock
        );
    }

    private static String csvCell(String raw) {
        String s = raw == null ? "" : raw;
        if (!s.isEmpty()) {
            char first = s.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
                s = "'" + s;
            }
        }
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    private record FilterSpec(
            UUID merchantId,
            Set<UUID> restrictedLocations,
            int days,
            String status,
            LocalDate fromLocal,
            Instant fromUtc,
            Instant toExclusiveUtc,
            Instant generatedAt
    ) {}

    private record PeriodAggregate(
            long ordersInPeriod,
            long validOrdersInPeriod,
            long completedOrdersInPeriod,
            long excludedOrdersInPeriod,
            long issueOrdersInPeriod,
            long negotiatedShippingOrdersInPeriod,
            long validOrderValueVnd,
            long completedOrderValueVnd
    ) {}

    private record SnapshotCounts(
            long activeCatalogItemsCount,
            long totalCatalogItemsCount,
            long activeLocationsCount,
            long lowStockCount
    ) {}
}
