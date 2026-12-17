package vn.covie.admin.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse;
import vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse.DailyMetricBucket;
import vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse.RecentOrderSummary;
import vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse.StatusBreakdownItem;
import vn.covie.admin.api.dto.AdminAnalyticsOverviewResponse.TypeBreakdownItem;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/**
 * Bounded, timezone-aware (Asia/Ho_Chi_Minh display buckets over UTC timestamps),
 * ADMIN-only analytics aggregation service backed directly by PostgreSQL tables.
 */
@Service
public class AdminAnalyticsService {
    public static final String METRIC_VERSION = "v1";
    public static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<Integer> ALLOWED_DAYS = Set.of(7, 30, 90);

    private final JdbcTemplate jdbc;
    private final AdminAccessPolicy access;
    private final AppClock clock;

    public AdminAnalyticsService(JdbcTemplate jdbc, AdminAccessPolicy access, AppClock clock) {
        this.jdbc = jdbc;
        this.access = access;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminAnalyticsOverviewResponse overview(int days) {
        access.requireAnyAdminGroup();
        if (!ALLOWED_DAYS.contains(days)) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Khoảng thời gian chỉ hỗ trợ 7, 30 hoặc 90 ngày."
            );
        }

        Instant now = clock.now();
        LocalDate todayLocal = now.atZone(DISPLAY_ZONE).toLocalDate();
        LocalDate toExclusiveLocal = todayLocal.plusDays(1);
        LocalDate fromLocal = toExclusiveLocal.minusDays(days);
        LocalDate prevFromLocal = fromLocal.minusDays(days);

        Instant fromUtc = fromLocal.atStartOfDay(DISPLAY_ZONE).toInstant();
        Instant toExclusiveUtc = toExclusiveLocal.atStartOfDay(DISPLAY_ZONE).toInstant();
        Instant prevFromUtc = prevFromLocal.atStartOfDay(DISPLAY_ZONE).toInstant();

        PeriodOrderAggregate currentOrders = queryOrderPeriodAggregate(fromUtc, toExclusiveUtc);
        PeriodOrderAggregate previousOrders = queryOrderPeriodAggregate(prevFromUtc, fromUtc);

        long currentBillingVnd = queryBillingRevenuePeriod(fromUtc, toExclusiveUtc);
        long previousBillingVnd = queryBillingRevenuePeriod(prevFromUtc, fromUtc);

        SnapshotCounts snapshots = querySnapshotCounts();
        List<DailyMetricBucket> dailySeries = queryDailySeries(fromLocal, days, fromUtc, toExclusiveUtc);
        List<StatusBreakdownItem> statusBreakdown = queryOrderStatusBreakdown(fromUtc, toExclusiveUtc);
        List<TypeBreakdownItem> typeBreakdown = queryOrderTypeBreakdown(fromUtc, toExclusiveUtc);
        List<RecentOrderSummary> recentOrders = queryRecentOrders();

        return new AdminAnalyticsOverviewResponse(
                METRIC_VERSION,
                DISPLAY_ZONE.getId(),
                days,
                fromUtc,
                toExclusiveUtc,
                now,
                "COMPLETE",
                currentOrders.ordersCount(),
                previousOrders.ordersCount(),
                computeDeltaPct(currentOrders.ordersCount(), previousOrders.ordersCount()),
                currentOrders.gmvVnd(),
                previousOrders.gmvVnd(),
                computeDeltaPct(currentOrders.gmvVnd(), previousOrders.gmvVnd()),
                currentBillingVnd,
                previousBillingVnd,
                computeDeltaPct(currentBillingVnd, previousBillingVnd),
                snapshots.totalUsers(),
                snapshots.activeMerchants(),
                snapshots.totalMerchants(),
                snapshots.openModerationCases(),
                snapshots.activeNeeds(),
                null,
                null,
                dailySeries,
                statusBreakdown,
                typeBreakdown,
                recentOrders
        );
    }

    static Double computeDeltaPct(long current, long previous) {
        if (previous <= 0L) {
            return null;
        }
        double pct = ((double) (current - previous) / (double) previous) * 100.0;
        return Math.round(pct * 10.0) / 10.0;
    }

    private PeriodOrderAggregate queryOrderPeriodAggregate(Instant fromUtc, Instant toExclusiveUtc) {
        return jdbc.query(
                """
                select
                  count(*) as orders_count,
                  coalesce(sum(
                    case
                      when status not in (
                        'EXPIRED',
                        'REJECTED_BY_SELLER',
                        'CANCELLED_BEFORE_CONFIRMATION',
                        'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
                        'CANCELLED_BY_SELLER_AFTER_CONFIRMATION'
                      ) then coalesce(total_amount, known_total)
                      else 0
                    end
                  ), 0) as gmv_vnd
                from orders
                where created_at >= ? and created_at < ?
                """,
                rs -> {
                    rs.next();
                    return new PeriodOrderAggregate(rs.getLong("orders_count"), rs.getLong("gmv_vnd"));
                },
                Timestamp.from(fromUtc),
                Timestamp.from(toExclusiveUtc)
        );
    }

    private long queryBillingRevenuePeriod(Instant fromUtc, Instant toExclusiveUtc) {
        Long sum = jdbc.queryForObject(
                """
                select coalesce(sum(amount_vnd), 0)
                from billing_invoices
                where status = 'PAID'
                  and coalesce(paid_at, created_at) >= ?
                  and coalesce(paid_at, created_at) < ?
                """,
                Long.class,
                Timestamp.from(fromUtc),
                Timestamp.from(toExclusiveUtc)
        );
        return sum == null ? 0L : sum;
    }

    private SnapshotCounts querySnapshotCounts() {
        return jdbc.query(
                """
                select
                  (select count(*) from users) as total_users,
                  (select count(*) from merchant_profiles where deleted_at is null and merchant_status = 'ACTIVE') as active_merchants,
                  (select count(*) from merchant_profiles where deleted_at is null) as total_merchants,
                  (select count(*) from moderation_cases where case_status = 'OPEN') as open_moderation_cases,
                  (select count(*) from need_requests where request_status = 'ACTIVE') as active_needs
                """,
                rs -> {
                    rs.next();
                    return new SnapshotCounts(
                            rs.getLong("total_users"),
                            rs.getLong("active_merchants"),
                            rs.getLong("total_merchants"),
                            rs.getLong("open_moderation_cases"),
                            rs.getLong("active_needs")
                    );
                }
        );
    }

    private List<DailyMetricBucket> queryDailySeries(
            LocalDate fromLocal,
            int days,
            Instant fromUtc,
            Instant toExclusiveUtc
    ) {
        Map<String, long[]> orderBuckets = new HashMap<>();
        jdbc.query(
                """
                select
                  to_char(created_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') as day_key,
                  count(*) as orders_count,
                  coalesce(sum(
                    case
                      when status not in (
                        'EXPIRED',
                        'REJECTED_BY_SELLER',
                        'CANCELLED_BEFORE_CONFIRMATION',
                        'CANCELLED_BY_BUYER_AFTER_CONFIRMATION',
                        'CANCELLED_BY_SELLER_AFTER_CONFIRMATION'
                      ) then coalesce(total_amount, known_total)
                      else 0
                    end
                  ), 0) as gmv_vnd
                from orders
                where created_at >= ? and created_at < ?
                group by 1
                """,
                rs -> {
                    orderBuckets.put(
                            rs.getString("day_key"),
                            new long[]{rs.getLong("orders_count"), rs.getLong("gmv_vnd")}
                    );
                },
                Timestamp.from(fromUtc),
                Timestamp.from(toExclusiveUtc)
        );

        Map<String, Long> billingBuckets = new HashMap<>();
        jdbc.query(
                """
                select
                  to_char(coalesce(paid_at, created_at) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') as day_key,
                  coalesce(sum(amount_vnd), 0) as revenue_vnd
                from billing_invoices
                where status = 'PAID'
                  and coalesce(paid_at, created_at) >= ?
                  and coalesce(paid_at, created_at) < ?
                group by 1
                """,
                rs -> {
                    billingBuckets.put(rs.getString("day_key"), rs.getLong("revenue_vnd"));
                },
                Timestamp.from(fromUtc),
                Timestamp.from(toExclusiveUtc)
        );

        List<DailyMetricBucket> result = new ArrayList<>(days);
        for (int i = 0; i < days; i++) {
            String key = fromLocal.plusDays(i).toString();
            long[] ord = orderBuckets.getOrDefault(key, new long[]{0L, 0L});
            long rev = billingBuckets.getOrDefault(key, 0L);
            result.add(new DailyMetricBucket(key, ord[0], ord[1], rev));
        }
        return result;
    }

    private List<StatusBreakdownItem> queryOrderStatusBreakdown(Instant fromUtc, Instant toExclusiveUtc) {
        List<Map.Entry<String, Long>> rows = jdbc.query(
                """
                select status, count(*) as cnt
                from orders
                where created_at >= ? and created_at < ?
                group by status
                order by cnt desc, status asc
                """,
                (rs, rowNum) -> Map.entry(rs.getString("status"), rs.getLong("cnt")),
                Timestamp.from(fromUtc),
                Timestamp.from(toExclusiveUtc)
        );
        long total = rows.stream().mapToLong(Map.Entry::getValue).sum();
        return rows.stream()
                .map(entry -> new StatusBreakdownItem(
                        entry.getKey(),
                        entry.getValue(),
                        total == 0 ? 0.0 : Math.round(((double) entry.getValue() / (double) total) * 1000.0) / 10.0
                ))
                .toList();
    }

    private List<TypeBreakdownItem> queryOrderTypeBreakdown(Instant fromUtc, Instant toExclusiveUtc) {
        List<Map.Entry<String, Long>> rows = jdbc.query(
                """
                select order_type, count(*) as cnt
                from orders
                where created_at >= ? and created_at < ?
                group by order_type
                order by cnt desc, order_type asc
                """,
                (rs, rowNum) -> Map.entry(rs.getString("order_type"), rs.getLong("cnt")),
                Timestamp.from(fromUtc),
                Timestamp.from(toExclusiveUtc)
        );
        long total = rows.stream().mapToLong(Map.Entry::getValue).sum();
        return rows.stream()
                .map(entry -> new TypeBreakdownItem(
                        entry.getKey(),
                        entry.getValue(),
                        total == 0 ? 0.0 : Math.round(((double) entry.getValue() / (double) total) * 1000.0) / 10.0
                ))
                .toList();
    }

    private List<RecentOrderSummary> queryRecentOrders() {
        return jdbc.query(
                """
                select
                  o.id,
                  o.order_code,
                  o.order_type,
                  o.status,
                  coalesce(o.total_amount, o.known_total) as amount_vnd,
                  coalesce(m.name, 'Gian hàng') as merchant_name,
                  o.created_at
                from orders o
                left join merchant_profiles m on m.id = o.merchant_profile_id
                order by o.created_at desc, o.id desc
                limit 10
                """,
                (rs, rowNum) -> new RecentOrderSummary(
                        rs.getObject("id", UUID.class),
                        rs.getString("order_code"),
                        rs.getString("order_type"),
                        rs.getString("status"),
                        rs.getLong("amount_vnd"),
                        rs.getString("merchant_name"),
                        rs.getTimestamp("created_at").toInstant()
                )
        );
    }

    private record PeriodOrderAggregate(long ordersCount, long gmvVnd) {}

    private record SnapshotCounts(
            long totalUsers,
            long activeMerchants,
            long totalMerchants,
            long openModerationCases,
            long activeNeeds
    ) {}
}
