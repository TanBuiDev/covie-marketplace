package vn.covie.admin.application;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.admin.security.AdminGroup;
import vn.covie.audit.AuditLogWriter;
import vn.covie.reputation.application.ReputationPolicyProvider;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

/**
 * Operational reporting & CSV export (POL-07), shipping fee null preservation (POL-06),
 * separate direct payment confirmation records (POL-02), and read-only reputation warnings (POL-07).
 */
@Service
public class AdminOperationalReportService {
    public static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<Integer> ALLOWED_DAYS = Set.of(7, 30, 90);
    private static final Set<String> VALID_DIRECT_PAYMENT_STATUSES = Set.of("UNCONFIRMED", "CONFIRMED_DIRECT", "DISPUTED");

    private final JdbcTemplate jdbc;
    private final AdminAccessPolicy adminAccess;
    private final ReputationPolicyProvider reputationPolicy;
    private final AuditLogWriter audit;
    private final AppClock clock;
    private final RequestIdAccessor requestIds;

    public AdminOperationalReportService(
            JdbcTemplate jdbc,
            AdminAccessPolicy adminAccess,
            ReputationPolicyProvider reputationPolicy,
            AuditLogWriter audit,
            AppClock clock,
            RequestIdAccessor requestIds) {
        this.jdbc = jdbc;
        this.adminAccess = adminAccess;
        this.reputationPolicy = reputationPolicy;
        this.audit = audit;
        this.clock = clock;
        this.requestIds = requestIds;
    }

    @Transactional(readOnly = true)
    public OperationalReportResponse operationalReport(
            int days,
            String status,
            UUID merchantId,
            UUID locationAreaId) {
        adminAccess.requireAnyGroup(AdminGroup.FINANCE, AdminGroup.SUPPORT);
        FilterSpec filter = buildFilter(days, status, merchantId, locationAreaId);
        List<OperationalOrderRow> rows = queryFilteredRows(filter);

        long validGmvVnd = 0L;
        long knownSubtotalVnd = 0L;
        long negotiatedShippingOrders = 0L;
        long directPaymentConfirmedCount = 0L;
        long completedOrdersCount = 0L;

        for (OperationalOrderRow r : rows) {
            knownSubtotalVnd += r.subtotalVnd();
            if ("NEGOTIATED".equals(r.shippingFeeType())) {
                negotiatedShippingOrders++;
            }
            if ("CONFIRMED_DIRECT".equals(r.directPaymentStatus())) {
                directPaymentConfirmedCount++;
            }
            if ("COMPLETED".equals(r.orderStatus())) {
                completedOrdersCount++;
            }
            if (!isExcludedFromGmv(r.orderStatus())) {
                validGmvVnd += r.totalAmountVnd() != null ? r.totalAmountVnd() : r.knownTotalVnd();
            }
        }

        return new OperationalReportResponse(
                days,
                DISPLAY_ZONE.getId(),
                filter.fromUtc(),
                filter.toExclusiveUtc(),
                filter.status(),
                filter.merchantId(),
                filter.locationAreaId(),
                rows.size(),
                completedOrdersCount,
                directPaymentConfirmedCount,
                negotiatedShippingOrders,
                knownSubtotalVnd,
                validGmvVnd,
                0L, // platformCommissionVnd strictly 0 per POL-01
                0L, // platformProcessingFeeVnd strictly 0 per POL-01
                rows);
    }

    @Transactional(readOnly = true)
    public String exportOperationalReportCsv(
            int days,
            String status,
            UUID merchantId,
            UUID locationAreaId) {
        OperationalReportResponse report = operationalReport(days, status, merchantId, locationAreaId);
        StringBuilder sb = new StringBuilder();
        sb.append("order_code,order_type,order_status,payment_method,direct_payment_status,merchant_name,location_area_name,subtotal_vnd,shipping_fee_type,shipping_fee_vnd,known_total_vnd,total_amount_vnd,commission_vnd,created_at\n");
        for (OperationalOrderRow r : report.items()) {
            sb.append(csv(r.orderCode())).append(',')
                    .append(csv(r.orderType())).append(',')
                    .append(csv(r.orderStatus())).append(',')
                    .append(csv(r.paymentMethod())).append(',')
                    .append(csv(r.directPaymentStatus())).append(',')
                    .append(csv(r.merchantName())).append(',')
                    .append(csv(r.locationAreaName())).append(',')
                    .append(r.subtotalVnd()).append(',')
                    .append(csv(r.shippingFeeType())).append(',')
                    .append(r.shippingFeeVnd() == null ? "" : r.shippingFeeVnd()).append(',')
                    .append(r.knownTotalVnd()).append(',')
                    .append(r.totalAmountVnd() == null ? "" : r.totalAmountVnd()).append(',')
                    .append("0,")
                    .append(csv(r.createdAt() == null ? "" : r.createdAt().toString()))
                    .append('\n');
        }
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public DirectPaymentRecordResponse getDirectPaymentRecord(UUID orderId) {
        adminAccess.requireAnyAdminGroup();
        DirectPaymentRecordResponse found = jdbc.query(
                """
                select
                    o.id as order_id,
                    o.order_code,
                    o.status as order_status,
                    o.payment_method,
                    o.subtotal,
                    o.shipping_fee_type,
                    o.shipping_fee,
                    o.known_total,
                    o.total_amount,
                    coalesce(dp.payment_status, 'UNCONFIRMED') as direct_payment_status,
                    dp.confirmed_by_user_id,
                    u.display_name as confirmed_by_name,
                    dp.confirmed_at,
                    dp.basis
                from orders o
                left join order_direct_payment_records dp on dp.order_id = o.id
                left join users u on u.id = dp.confirmed_by_user_id
                where o.id = ?
                """,
                rs -> rs.next()
                        ? new DirectPaymentRecordResponse(
                                rs.getObject("order_id", UUID.class),
                                rs.getString("order_code"),
                                rs.getString("order_status"),
                                rs.getString("payment_method"),
                                rs.getLong("subtotal"),
                                rs.getString("shipping_fee_type"),
                                rs.getObject("shipping_fee") == null ? null : rs.getLong("shipping_fee"),
                                rs.getLong("known_total"),
                                rs.getObject("total_amount") == null ? null : rs.getLong("total_amount"),
                                rs.getString("direct_payment_status"),
                                rs.getObject("confirmed_by_user_id", UUID.class),
                                rs.getString("confirmed_by_name"),
                                rs.getTimestamp("confirmed_at") == null ? null : rs.getTimestamp("confirmed_at").toInstant(),
                                rs.getString("basis"))
                        : null,
                orderId);
        if (found == null) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Order not found.");
        }
        return found;
    }

    @Transactional
    public DirectPaymentRecordResponse updateDirectPaymentRecord(UUID orderId, UpdateDirectPaymentRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.FINANCE, AdminGroup.SUPPORT);
        getDirectPaymentRecord(orderId);
        String paymentStatus = request == null || request.paymentStatus() == null
                ? ""
                : request.paymentStatus().trim().toUpperCase(Locale.ROOT);
        if (!VALID_DIRECT_PAYMENT_STATUSES.contains(paymentStatus)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY,
                    "paymentStatus must be UNCONFIRMED, CONFIRMED_DIRECT, or DISPUTED.");
        }
        String basis = request.basis() == null || request.basis().isBlank() ? null : request.basis().trim();
        if ("CONFIRMED_DIRECT".equals(paymentStatus) && (basis == null || basis.length() < 3)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY,
                    "Cần ghi rõ căn cứ khi xác nhận người mua đã thanh toán trực tiếp cho cửa hàng.");
        }
        Instant now = clock.now();
        Timestamp ts = Timestamp.from(now);
        boolean confirmed = "CONFIRMED_DIRECT".equals(paymentStatus);

        jdbc.update(
                """
                insert into order_direct_payment_records (order_id, payment_status, confirmed_by_user_id, confirmed_at, basis, updated_at)
                values (?, ?, ?, ?, ?, ?)
                on conflict (order_id) do update set
                    payment_status = excluded.payment_status,
                    confirmed_by_user_id = excluded.confirmed_by_user_id,
                    confirmed_at = excluded.confirmed_at,
                    basis = excluded.basis,
                    updated_at = excluded.updated_at
                """,
                orderId,
                paymentStatus,
                confirmed ? actor.userId() : null,
                confirmed ? ts : null,
                basis,
                ts);

        audit.securityEvent(
                actor.userId(),
                "ORDER_DIRECT_PAYMENT_UPDATED",
                "ORDER_DIRECT_PAYMENT",
                orderId,
                requestIds.current(),
                Map.of("paymentStatus", paymentStatus, "basis", basis == null ? "" : basis));

        return getDirectPaymentRecord(orderId);
    }

    @Transactional(readOnly = true)
    public List<AdminUserReputationRow> listUserReputations() {
        adminAccess.requireAnyAdminGroup();
        long minEligible = reputationPolicy.minimumEligibleOrdersForWarning();
        int warnThresholdBps = reputationPolicy.buyerWarningThresholdBasisPoints();

        return jdbc.query(
                """
                select
                    u.id as user_id,
                    u.display_name,
                    u.account_status,
                    coalesce(r.eligible_order_count, 0) as eligible_order_count,
                    coalesce(r.completed_order_count, 0) as completed_order_count,
                    r.completion_rate_basis_points
                from users u
                left join user_reputation_stats r on r.user_id = u.id
                where u.deleted_at is null
                order by u.created_at desc, u.id desc
                limit 200
                """,
                (rs, idx) -> {
                    long eligible = rs.getLong("eligible_order_count");
                    long completed = rs.getLong("completed_order_count");
                    Integer bps = rs.getObject("completion_rate_basis_points") == null
                            ? null
                            : rs.getInt("completion_rate_basis_points");
                    boolean insufficient = eligible < minEligible || bps == null;
                    boolean warning = !insufficient && bps < warnThresholdBps;
                    String labelVi = insufficient
                            ? "Chưa đủ dữ liệu"
                            : (warning ? "Cảnh báo tỷ lệ hoàn tất thấp" : "Ổn định");
                    return new AdminUserReputationRow(
                            rs.getObject("user_id", UUID.class),
                            rs.getString("display_name"),
                            rs.getString("account_status"),
                            eligible,
                            completed,
                            eligible == 0 ? null : bps,
                            minEligible,
                            warnThresholdBps,
                            insufficient,
                            warning,
                            labelVi);
                });
    }

    @Transactional(readOnly = true)
    public List<AdminMerchantReputationRow> listMerchantReputations() {
        adminAccess.requireAnyAdminGroup();
        long minEligible = reputationPolicy.minimumEligibleOrdersForWarning();

        return jdbc.query(
                """
                select
                    m.id as merchant_id,
                    m.name as merchant_name,
                    m.merchant_status,
                    coalesce(r.eligible_order_count, 0) as eligible_order_count,
                    coalesce(r.completed_order_count, 0) as completed_order_count,
                    r.completion_rate_basis_points
                from merchant_profiles m
                left join merchant_reputation_stats r on r.merchant_profile_id = m.id
                where m.deleted_at is null
                order by m.created_at desc, m.id desc
                limit 200
                """,
                (rs, idx) -> {
                    long eligible = rs.getLong("eligible_order_count");
                    long completed = rs.getLong("completed_order_count");
                    Integer bps = rs.getObject("completion_rate_basis_points") == null
                            ? null
                            : rs.getInt("completion_rate_basis_points");
                    boolean insufficient = eligible < minEligible || bps == null;
                    String labelVi = insufficient ? "Chưa đủ dữ liệu" : "Đủ dữ liệu đánh giá";
                    return new AdminMerchantReputationRow(
                            rs.getObject("merchant_id", UUID.class),
                            rs.getString("merchant_name"),
                            rs.getString("merchant_status"),
                            eligible,
                            completed,
                            eligible == 0 ? null : bps,
                            minEligible,
                            insufficient,
                            labelVi);
                });
    }

    private FilterSpec buildFilter(int days, String status, UUID merchantId, UUID locationAreaId) {
        if (!ALLOWED_DAYS.contains(days)) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Khoảng thời gian chỉ hỗ trợ 7, 30 hoặc 90 ngày.");
        }
        Instant now = clock.now();
        LocalDate todayLocal = now.atZone(DISPLAY_ZONE).toLocalDate();
        LocalDate toExclusiveLocal = todayLocal.plusDays(1);
        LocalDate fromLocal = toExclusiveLocal.minusDays(days);
        Instant fromUtc = fromLocal.atStartOfDay(DISPLAY_ZONE).toInstant();
        Instant toExclusiveUtc = toExclusiveLocal.atStartOfDay(DISPLAY_ZONE).toInstant();
        String normStatus = status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)
                ? null
                : status.trim().toUpperCase(Locale.ROOT);
        return new FilterSpec(fromUtc, toExclusiveUtc, normStatus, merchantId, locationAreaId);
    }

    private List<OperationalOrderRow> queryFilteredRows(FilterSpec filter) {
        StringBuilder sql = new StringBuilder("""
                select
                    o.id as order_id,
                    o.order_code,
                    o.order_type,
                    o.status as order_status,
                    o.payment_method,
                    coalesce(dp.payment_status, 'UNCONFIRMED') as direct_payment_status,
                    o.merchant_profile_id,
                    coalesce(mp.name, 'Cửa hàng CoVie') as merchant_name,
                    ml.location_area_id,
                    coalesce(la.name, 'Chưa gắn địa bàn') as location_area_name,
                    o.subtotal,
                    o.shipping_fee_type,
                    o.shipping_fee,
                    o.known_total,
                    o.total_amount,
                    o.created_at
                from orders o
                left join merchant_profiles mp on mp.id = o.merchant_profile_id
                left join merchant_locations ml on ml.id = o.merchant_location_id
                left join location_areas la on la.id = ml.location_area_id
                left join order_direct_payment_records dp on dp.order_id = o.id
                where o.created_at >= ? and o.created_at < ?
                """);
        List<Object> args = new ArrayList<>();
        args.add(Timestamp.from(filter.fromUtc()));
        args.add(Timestamp.from(filter.toExclusiveUtc()));

        if (filter.status() != null) {
            sql.append(" and o.status = ?");
            args.add(filter.status());
        }
        if (filter.merchantId() != null) {
            sql.append(" and o.merchant_profile_id = ?");
            args.add(filter.merchantId());
        }
        if (filter.locationAreaId() != null) {
            sql.append(" and ml.location_area_id = ?");
            args.add(filter.locationAreaId());
        }
        sql.append(" order by o.created_at desc, o.id desc limit 500");

        return jdbc.query(
                sql.toString(),
                (rs, idx) -> {
                    String feeType = rs.getString("shipping_fee_type");
                    Long shippingFee = rs.getObject("shipping_fee") == null ? null : rs.getLong("shipping_fee");
                    Long totalAmount = rs.getObject("total_amount") == null ? null : rs.getLong("total_amount");
                    // Preserve null shippingFee & totalAmount strictly when NEGOTIATED (POL-06)
                    if ("NEGOTIATED".equals(feeType)) {
                        shippingFee = null;
                        totalAmount = null;
                    }
                    return new OperationalOrderRow(
                            rs.getObject("order_id", UUID.class),
                            rs.getString("order_code"),
                            rs.getString("order_type"),
                            rs.getString("order_status"),
                            rs.getString("payment_method"),
                            rs.getString("direct_payment_status"),
                            rs.getObject("merchant_profile_id", UUID.class),
                            rs.getString("merchant_name"),
                            rs.getObject("location_area_id", UUID.class),
                            rs.getString("location_area_name"),
                            rs.getLong("subtotal"),
                            feeType,
                            shippingFee,
                            rs.getLong("known_total"),
                            totalAmount,
                            rs.getTimestamp("created_at").toInstant());
                },
                args.toArray());
    }

    private static boolean isExcludedFromGmv(String status) {
        return Set.of(
                "EXPIRED",
                "REJECTED_BY_SELLER",
                "CANCELLED_BEFORE_CONFIRMATION",
                "CANCELLED_BY_BUYER_AFTER_CONFIRMATION",
                "CANCELLED_BY_SELLER_AFTER_CONFIRMATION"
        ).contains(status);
    }

    private static String csv(String value) {
        if (value == null) return "";
        String escaped = value.replace("\"", "\"\"");
        if (escaped.contains(",") || escaped.contains("\"") || escaped.contains("\n") || escaped.contains("\r")) {
            return "\"" + escaped + "\"";
        }
        return escaped;
    }

    private record FilterSpec(
            Instant fromUtc, Instant toExclusiveUtc, String status, UUID merchantId, UUID locationAreaId) {}

    public record OperationalOrderRow(
            UUID orderId,
            String orderCode,
            String orderType,
            String orderStatus,
            String paymentMethod,
            String directPaymentStatus,
            UUID merchantId,
            String merchantName,
            UUID locationAreaId,
            String locationAreaName,
            long subtotalVnd,
            String shippingFeeType,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long shippingFeeVnd,
            long knownTotalVnd,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long totalAmountVnd,
            Instant createdAt) {}

    public record OperationalReportResponse(
            int rangeDays,
            String timezone,
            Instant fromUtc,
            Instant toExclusiveUtc,
            String filterStatus,
            UUID filterMerchantId,
            UUID filterLocationAreaId,
            long ordersCount,
            long completedOrdersCount,
            long directPaymentConfirmedCount,
            long negotiatedShippingOrdersCount,
            long knownSubtotalVnd,
            long validGmvVnd,
            long platformCommissionVnd,
            long platformProcessingFeeVnd,
            List<OperationalOrderRow> items) {}

    public record DirectPaymentRecordResponse(
            UUID orderId,
            String orderCode,
            String orderStatus,
            String paymentMethod,
            long subtotalVnd,
            String shippingFeeType,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long shippingFeeVnd,
            long knownTotalVnd,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long totalAmountVnd,
            String directPaymentStatus,
            UUID confirmedByUserId,
            String confirmedByName,
            Instant confirmedAt,
            String basis) {}

    public record UpdateDirectPaymentRequest(String paymentStatus, String basis) {}

    public record AdminUserReputationRow(
            UUID userId,
            String displayName,
            String accountStatus,
            long eligibleOrderCount,
            long completedOrderCount,
            Integer completionRateBasisPoints,
            long minimumEligibleOrders,
            int warningThresholdBasisPoints,
            boolean insufficientData,
            boolean warningFlag,
            String statusLabelVi) {}

    public record AdminMerchantReputationRow(
            UUID merchantId,
            String merchantName,
            String merchantStatus,
            long eligibleOrderCount,
            long completedOrderCount,
            Integer completionRateBasisPoints,
            long minimumEligibleOrders,
            boolean insufficientData,
            String statusLabelVi) {}
}
