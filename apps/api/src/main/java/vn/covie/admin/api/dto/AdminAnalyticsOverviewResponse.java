package vn.covie.admin.api.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Authoritative read projection for the Admin Analytics Dashboard.
 * Separates marketplace GMV (goods/services value excluding canceled/rejected/expired orders)
 * from recognized platform billing revenue (PAID seller billing invoices).
 * Unsourced metrics (profitVnd, trafficVisits) remain explicitly null rather than fabricated zeros.
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record AdminAnalyticsOverviewResponse(
        String metricVersion,
        String timezone,
        int rangeDays,
        Instant from,
        Instant toExclusive,
        Instant generatedAt,
        String dataCompleteness,
        long ordersCount,
        long previousOrdersCount,
        Double ordersDeltaPct,
        long gmvVnd,
        long previousGmvVnd,
        Double gmvDeltaPct,
        long platformBillingRevenueVnd,
        long previousPlatformBillingRevenueVnd,
        Double platformBillingRevenueDeltaPct,
        long totalUsers,
        long activeMerchants,
        long totalMerchants,
        long openModerationCases,
        long activeNeeds,
        Long profitVnd,
        Long trafficVisits,
        List<DailyMetricBucket> dailySeries,
        List<StatusBreakdownItem> orderStatusBreakdown,
        List<TypeBreakdownItem> orderTypeBreakdown,
        List<RecentOrderSummary> recentOrders
) {
    public record DailyMetricBucket(
            String date,
            long ordersCount,
            long gmvVnd,
            long platformBillingRevenueVnd
    ) {}

    public record StatusBreakdownItem(
            String status,
            long count,
            double sharePct
    ) {}

    public record TypeBreakdownItem(
            String type,
            long count,
            double sharePct
    ) {}

    public record RecentOrderSummary(
            UUID id,
            String orderCode,
            String orderType,
            String status,
            long amountVnd,
            String merchantName,
            Instant createdAt
    ) {}
}
