package vn.covie.orders.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Merchant-scoped, timezone-aware (Asia/Ho_Chi_Minh) operational analytics response
 * backed directly by PostgreSQL aggregations (no 50-order pagination cap).
 * Follows POL-01 (0% commission / 0 VND processing fee), POL-02 (direct payment separation),
 * and POL-06 (preserves null totalAmountVnd for NEGOTIATED shipping).
 */
public record MerchantAnalyticsOverviewResponse(
        String metricVersion,
        String timezone,
        int rangeDays,
        String filterStatus,
        Instant fromUtc,
        Instant toExclusiveUtc,
        Instant generatedAt,
        String dataCompleteness,
        boolean locationRestricted,
        long totalOrdersAllTime,
        long ordersInPeriod,
        long validOrdersInPeriod,
        long completedOrdersInPeriod,
        long excludedOrdersInPeriod,
        long issueOrdersInPeriod,
        long negotiatedShippingOrdersInPeriod,
        long validOrderValueVnd,
        long completedOrderValueVnd,
        long platformCommissionVnd,
        long platformProcessingFeeVnd,
        long activeCatalogItemsCount,
        long totalCatalogItemsCount,
        long activeLocationsCount,
        long lowStockCount,
        List<DailyMetricBucket> dailySeries,
        List<StatusBreakdownItem> statusBreakdown,
        List<RecentOrderSummary> recentOrders
) {
    public record DailyMetricBucket(
            String date,
            long ordersCount,
            long validOrdersCount,
            long completedOrdersCount,
            long negotiatedShippingOrdersCount,
            long validOrderValueVnd
    ) {}

    public record StatusBreakdownItem(
            String status,
            long count,
            long validOrderValueVnd,
            double sharePct
    ) {}

    public record RecentOrderSummary(
            UUID id,
            String orderCode,
            String orderType,
            String status,
            long knownAmountVnd,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long totalAmountVnd,
            String shippingFeeType,
            boolean negotiatedShippingPending,
            Instant createdAt
    ) {}
}
