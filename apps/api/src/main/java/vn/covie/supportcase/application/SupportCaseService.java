package vn.covie.supportcase.application;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.admin.security.AdminGroup;
import vn.covie.audit.AuditLogWriter;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.merchants.security.MerchantCapability;
import vn.covie.shared.id.UuidV7Generator;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

/**
 * Shared Order Complaint & CSKH Case service implementing POL-03:
 * - Return/complaint windows derived strictly from /policies/returns and real order business timestamps:
 *   FRESH_FOOD (2h), GROCERY_HOME (7d = 168h), RESALE (48h), SERVICE (24h).
 * - Missing received/performed timestamp NEVER auto-rejects using order.created_at; instead flags manualReviewRequired=true.
 * - Direct refund agreement ("Đã đồng ý hoàn") and refund confirmation ("Đã xác nhận hoàn") are recorded separately
 *   with actor, timestamp, and basis. Zero platform payout or money transfer commands are issued.
 */
@Service
public class SupportCaseService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter CODE_DATE = DateTimeFormatter.ofPattern("yyMMdd").withZone(VN_ZONE);
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private static final Set<String> FRESH_FOOD_SLUG_KEYWORDS = Set.of(
            "am-thuc", "do-an", "do-tuoi", "thuc-pham", "do-uong", "nong-san",
            "banh-ngot", "trai-cay", "rau-cu", "thit-ca", "fresh", "cooked",
            "bakery", "coffee", "milktea", "juice", "smoothie", "food", "beverage", "produce"
    );

    private static final Set<String> VALID_CATEGORIES = Set.of(
            "QUALITY_DEFECT", "WRONG_OR_MISSING_ITEM", "CONDITION_MISMATCH",
            "SERVICE_INCOMPLETE", "DELIVERY_ISSUE", "OTHER"
    );

    private static final Set<String> VALID_REMEDIES = Set.of(
            "EXCHANGE", "REDO_SERVICE", "DIRECT_REFUND", "SUPPORT_REVIEW"
    );

    private static final Set<String> VALID_RESOLUTIONS = Set.of(
            "EXCHANGE", "REDO_SERVICE", "DIRECT_REFUND", "REJECTED", "CLOSED_NO_ACTION"
    );

    private static final Set<String> VALID_STATUSES = Set.of(
            "OPEN", "WAITING_SELLER", "SELLER_RESPONDED", "IN_REVIEW", "RESOLVED", "CLOSED"
    );

    private final JdbcTemplate jdbc;
    private final CurrentActorProvider actors;
    private final MerchantAccessPolicy merchantAccess;
    private final AdminAccessPolicy adminAccess;
    private final AuditLogWriter audit;
    private final UuidV7Generator ids;
    private final AppClock clock;
    private final RequestIdAccessor requestIds;

    public SupportCaseService(
            JdbcTemplate jdbc,
            CurrentActorProvider actors,
            MerchantAccessPolicy merchantAccess,
            AdminAccessPolicy adminAccess,
            AuditLogWriter audit,
            UuidV7Generator ids,
            AppClock clock,
            RequestIdAccessor requestIds) {
        this.jdbc = jdbc;
        this.actors = actors;
        this.merchantAccess = merchantAccess;
        this.adminAccess = adminAccess;
        this.audit = audit;
        this.ids = ids;
        this.clock = clock;
        this.requestIds = requestIds;
    }

    @Transactional(readOnly = true)
    public ComplaintEligibilityResponse checkEligibilityForBuyer(UUID orderId) {
        CurrentActor actor = actors.currentActor();
        OrderContext order = loadOrderContext(orderId);
        if (!actor.userId().equals(order.buyerUserId())) {
            throw notFound("Order not found.");
        }
        PolicyEvaluation eval = evaluatePolicyWindow(order, clock.now());
        UUID activeCaseId = findActiveCaseId(orderId);
        return new ComplaintEligibilityResponse(
                order.orderId(),
                order.orderCode(),
                eval.policyGroup(),
                eval.policyGroupLabelVi(),
                eval.policyWindowHours(),
                eval.policyConditionVi(),
                eval.anchorType(),
                eval.anchorAt(),
                eval.deadlineAt(),
                eval.windowStatus(),
                eval.eligible(),
                eval.manualReviewRequired(),
                eval.reasonVi(),
                activeCaseId);
    }

    @Transactional
    public SupportCaseDetailResponse openByBuyer(OpenSupportCaseRequest request) {
        CurrentActor actor = actors.currentActor();
        if (request == null || request.orderId() == null) {
            throw invalid("orderId is required.");
        }
        String category = normalizeEnum(request.category(), VALID_CATEGORIES, "category");
        String remedy = normalizeEnum(
                request.requestedRemedy() == null ? "SUPPORT_REVIEW" : request.requestedRemedy(),
                VALID_REMEDIES,
                "requestedRemedy");
        String subject = requireText(request.subject(), 3, 160, "subject");
        String description = requireText(request.description(), 5, 4000, "description");
        String evidenceNotes = trimOrNull(request.evidenceNotes(), 2000);

        OrderContext order = loadOrderContext(request.orderId());
        if (!actor.userId().equals(order.buyerUserId())) {
            throw notFound("Order not found.");
        }

        UUID existingActive = findActiveCaseId(order.orderId());
        if (existingActive != null) {
            throw new ApiException(
                    ErrorCode.ORDER_STATE_CONFLICT,
                    HttpStatus.CONFLICT,
                    "Đơn hàng này đã có một yêu cầu khiếu nại đang xử lý.",
                    Map.of("existingCaseId", existingActive.toString()));
        }

        Instant now = clock.now();
        PolicyEvaluation eval = evaluatePolicyWindow(order, now);
        if (!eval.eligible()) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    eval.reasonVi(),
                    Map.of(
                            "policyGroup", eval.policyGroup(),
                            "policyWindowHours", eval.policyWindowHours(),
                            "policyAnchorAt", eval.anchorAt() == null ? "" : eval.anchorAt().toString(),
                            "policyDeadlineAt", eval.deadlineAt() == null ? "" : eval.deadlineAt().toString(),
                            "windowStatus", eval.windowStatus()));
        }

        UUID caseId = ids.generate();
        String caseCode = generateCaseCode(caseId, now);
        String initialStatus = "WAITING_SELLER";
        Timestamp ts = Timestamp.from(now);

        try {
            jdbc.update(
                    """
                    insert into support_cases (
                        id, case_code, order_id, order_code, buyer_user_id, merchant_profile_id, merchant_location_id,
                        policy_group, policy_window_hours, policy_anchor_type, policy_anchor_at, policy_deadline_at,
                        window_status, manual_review_required, category, subject, description, evidence_notes,
                        requested_remedy, status, version, created_at, updated_at
                    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
                    """,
                    caseId,
                    caseCode,
                    order.orderId(),
                    order.orderCode(),
                    order.buyerUserId(),
                    order.merchantProfileId(),
                    order.merchantLocationId(),
                    eval.policyGroup(),
                    eval.policyWindowHours(),
                    eval.anchorType(),
                    eval.anchorAt() == null ? null : Timestamp.from(eval.anchorAt()),
                    eval.deadlineAt() == null ? null : Timestamp.from(eval.deadlineAt()),
                    eval.windowStatus(),
                    eval.manualReviewRequired(),
                    category,
                    subject,
                    description,
                    evidenceNotes,
                    remedy,
                    initialStatus,
                    ts,
                    ts);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(
                    ErrorCode.ORDER_STATE_CONFLICT,
                    HttpStatus.CONFLICT,
                    "Đơn hàng này đã có yêu cầu khiếu nại đang hoạt động.");
        }

        insertMessage(caseId, actor.userId(), "BUYER", "PUBLIC", description, now);
        String openSummary = eval.manualReviewRequired()
                ? "Người mua mở khiếu nại (thiếu mốc nhận hàng/thực hiện dịch vụ — cần CSKH xem xét thủ công)."
                : "Người mua mở khiếu nại trong thời hạn chính sách (" + eval.policyGroupLabelVi() + ").";
        insertEvent(
                caseId,
                "CASE_OPENED",
                actor.userId(),
                "BUYER",
                null,
                initialStatus,
                openSummary,
                Map.of(
                        "policyGroup", eval.policyGroup(),
                        "windowStatus", eval.windowStatus(),
                        "manualReviewRequired", eval.manualReviewRequired()),
                now);

        audit.securityEvent(
                actor.userId(),
                "SUPPORT_CASE_OPENED",
                "SUPPORT_CASE",
                caseId,
                requestIds.current(),
                Map.of(
                        "caseCode", caseCode,
                        "orderId", order.orderId().toString(),
                        "policyGroup", eval.policyGroup(),
                        "windowStatus", eval.windowStatus()));

        return loadDetail(caseId, false);
    }

    @Transactional(readOnly = true)
    public List<SupportCaseSummaryResponse> listForBuyer() {
        CurrentActor actor = actors.currentActor();
        return querySummaries("where sc.buyer_user_id = ?", List.of(actor.userId()));
    }

    @Transactional(readOnly = true)
    public SupportCaseDetailResponse getForBuyer(UUID caseId) {
        CurrentActor actor = actors.currentActor();
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        if (!actor.userId().equals(summary.buyerUserId())) {
            throw notFound("Support case not found.");
        }
        return loadDetail(caseId, false);
    }

    @Transactional
    public SupportCaseDetailResponse buyerReply(UUID caseId, ReplySupportCaseRequest request) {
        CurrentActor actor = actors.currentActor();
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        if (!actor.userId().equals(summary.buyerUserId())) {
            throw notFound("Support case not found.");
        }
        if ("CLOSED".equals(summary.status())) {
            throw new ApiException(ErrorCode.ORDER_STATE_CONFLICT, HttpStatus.CONFLICT, "Hồ sơ đã đóng, không thể gửi thêm tin nhắn.");
        }
        String body = requireText(request == null ? null : request.body(), 2, 4000, "body");
        Instant now = clock.now();
        insertMessage(caseId, actor.userId(), "BUYER", "PUBLIC", body, now);
        insertEvent(caseId, "BUYER_REPLIED", actor.userId(), "BUYER", summary.status(), summary.status(),
                "Người mua bổ sung phản hồi.", Map.of(), now);
        touchCase(caseId, null, now);
        return loadDetail(caseId, false);
    }

    @Transactional(readOnly = true)
    public List<SupportCaseSummaryResponse> listForMerchant(UUID merchantId) {
        merchantAccess.require(merchantId, MerchantCapability.VIEW_ORDERS);
        return querySummaries("where sc.merchant_profile_id = ?", List.of(merchantId));
    }

    @Transactional(readOnly = true)
    public SupportCaseDetailResponse getForMerchant(UUID merchantId, UUID caseId) {
        merchantAccess.require(merchantId, MerchantCapability.VIEW_ORDERS);
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        if (!merchantId.equals(summary.merchantProfileId())) {
            throw notFound("Support case not found.");
        }
        return loadDetail(caseId, false);
    }

    @Transactional
    public SupportCaseDetailResponse sellerRespond(UUID merchantId, UUID caseId, SellerRespondRequest request) {
        var access = merchantAccess.require(merchantId, MerchantCapability.PROCESS_ORDERS);
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        if (!merchantId.equals(summary.merchantProfileId())) {
            throw notFound("Support case not found.");
        }
        if ("RESOLVED".equals(summary.status()) || "CLOSED".equals(summary.status())) {
            throw new ApiException(ErrorCode.ORDER_STATE_CONFLICT, HttpStatus.CONFLICT, "Hồ sơ đã hoàn tất hoặc đã đóng.");
        }
        String body = requireText(request == null ? null : request.body(), 2, 4000, "body");
        String proposedRemedy = request != null && request.proposedRemedy() != null && !request.proposedRemedy().isBlank()
                ? normalizeEnum(request.proposedRemedy(), VALID_REMEDIES, "proposedRemedy")
                : null;
        Instant now = clock.now();
        String messageBody = proposedRemedy == null
                ? body
                : "[Đề xuất của cửa hàng: " + remedyLabelVi(proposedRemedy) + "] " + body;
        String nextStatus = "SELLER_RESPONDED";

        insertMessage(caseId, access.userId(), "SELLER", "PUBLIC", messageBody, now);
        insertEvent(
                caseId,
                "SELLER_RESPONDED",
                access.userId(),
                "SELLER",
                summary.status(),
                nextStatus,
                "Cửa hàng đã gửi phản hồi cho hồ sơ khiếu nại.",
                proposedRemedy == null ? Map.of() : Map.of("proposedRemedy", proposedRemedy),
                now);
        touchCase(caseId, nextStatus, now);

        audit.securityEvent(
                access.userId(),
                "SUPPORT_CASE_SELLER_RESPONDED",
                "SUPPORT_CASE",
                caseId,
                requestIds.current(),
                Map.of("merchantId", merchantId.toString(), "nextStatus", nextStatus));

        return loadDetail(caseId, false);
    }

    @Transactional(readOnly = true)
    public List<SupportCaseSummaryResponse> listForAdmin(String status, String q) {
        adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        StringBuilder where = new StringBuilder("where 1=1");
        List<Object> args = new ArrayList<>();
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)) {
            String normalized = normalizeEnum(status, VALID_STATUSES, "status");
            where.append(" and sc.status = ?");
            args.add(normalized);
        }
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            where.append(" and (lower(sc.case_code) like ? or lower(sc.order_code) like ? or lower(sc.subject) like ?)");
            args.add(like);
            args.add(like);
            args.add(like);
        }
        return querySummaries(where.toString(), args);
    }

    @Transactional(readOnly = true)
    public SupportCaseDetailResponse getForAdmin(UUID caseId) {
        adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        loadSummaryOrThrow(caseId);
        return loadDetail(caseId, true);
    }

    @Transactional
    public SupportCaseDetailResponse adminReply(UUID caseId, AdminMessageRequest request) {
        CurrentActor actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        String body = requireText(request == null ? null : request.body(), 2, 4000, "body");
        boolean internal = request != null && Boolean.TRUE.equals(request.internalNote());
        String visibility = internal ? "INTERNAL" : "PUBLIC";
        Instant now = clock.now();
        String nextStatus = ("OPEN".equals(summary.status()) || "SELLER_RESPONDED".equals(summary.status()))
                ? "IN_REVIEW"
                : summary.status();

        insertMessage(caseId, actor.userId(), "SUPPORT", visibility, body, now);
        insertEvent(
                caseId,
                internal ? "INTERNAL_NOTE_ADDED" : "SUPPORT_REPLIED",
                actor.userId(),
                "SUPPORT",
                summary.status(),
                nextStatus,
                internal ? "CSKH thêm ghi chú nội bộ." : "Nhân viên CSKH đã phản hồi.",
                Map.of("visibility", visibility),
                now);
        jdbc.update(
                """
                update support_cases
                set status = ?, assigned_staff_user_id = coalesce(assigned_staff_user_id, ?),
                    version = version + 1, updated_at = ?
                where id = ?
                """,
                nextStatus,
                actor.userId(),
                Timestamp.from(now),
                caseId);
        return loadDetail(caseId, true);
    }

    @Transactional
    public SupportCaseDetailResponse recordRefundAgreement(UUID caseId, RefundAgreementRequest request) {
        CurrentActor actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        if (request == null || request.amountVnd() == null || request.amountVnd() <= 0) {
            throw invalid("amountVnd must be greater than 0.");
        }
        String basis = requireText(request.basis(), 3, 2000, "basis");
        Instant now = clock.now();
        String nextStatus = ("OPEN".equals(summary.status()) || "WAITING_SELLER".equals(summary.status()) || "SELLER_RESPONDED".equals(summary.status()))
                ? "IN_REVIEW"
                : summary.status();

        jdbc.update(
                """
                update support_cases
                set refund_agreed_amount_vnd = ?,
                    refund_agreed_by_user_id = ?,
                    refund_agreed_at = ?,
                    refund_agreed_basis = ?,
                    status = ?,
                    assigned_staff_user_id = coalesce(assigned_staff_user_id, ?),
                    version = version + 1,
                    updated_at = ?
                where id = ?
                """,
                request.amountVnd(),
                actor.userId(),
                Timestamp.from(now),
                basis,
                nextStatus,
                actor.userId(),
                Timestamp.from(now),
                caseId);

        insertEvent(
                caseId,
                "REFUND_AGREED",
                actor.userId(),
                "SUPPORT",
                summary.status(),
                nextStatus,
                "Ghi nhận đã đồng ý hoàn trực tiếp " + String.format("%,d", request.amountVnd()) + " ₫ (cửa hàng hoàn trực tiếp, sàn không chuyển tiền).",
                Map.of("amountVnd", request.amountVnd(), "basis", basis),
                now);

        audit.securityEvent(
                actor.userId(),
                "SUPPORT_REFUND_AGREED",
                "SUPPORT_CASE",
                caseId,
                requestIds.current(),
                Map.of(
                        "caseCode", summary.caseCode(),
                        "orderId", summary.orderId().toString(),
                        "amountVnd", request.amountVnd(),
                        "basis", basis));

        return loadDetail(caseId, true);
    }

    @Transactional
    public SupportCaseDetailResponse recordRefundConfirmation(UUID caseId, RefundConfirmationRequest request) {
        CurrentActor actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        if (summary.refundAgreedAt() == null) {
            throw new ApiException(
                    ErrorCode.ORDER_STATE_CONFLICT,
                    HttpStatus.CONFLICT,
                    "Cần ghi nhận mốc 'Đã đồng ý hoàn' trước khi xác nhận đã hoàn tiền trực tiếp.");
        }
        String basis = requireText(request == null ? null : request.basis(), 3, 2000, "basis");
        Instant now = clock.now();

        jdbc.update(
                """
                update support_cases
                set refund_confirmed_by_user_id = ?,
                    refund_confirmed_at = ?,
                    refund_confirmed_basis = ?,
                    assigned_staff_user_id = coalesce(assigned_staff_user_id, ?),
                    version = version + 1,
                    updated_at = ?
                where id = ?
                """,
                actor.userId(),
                Timestamp.from(now),
                basis,
                actor.userId(),
                Timestamp.from(now),
                caseId);

        insertEvent(
                caseId,
                "REFUND_CONFIRMED",
                actor.userId(),
                "SUPPORT",
                summary.status(),
                summary.status(),
                "Ghi nhận đã xác nhận hoàn tiền trực tiếp kèm căn cứ đối chiếu.",
                Map.of("basis", basis),
                now);

        audit.securityEvent(
                actor.userId(),
                "SUPPORT_REFUND_CONFIRMED",
                "SUPPORT_CASE",
                caseId,
                requestIds.current(),
                Map.of(
                        "caseCode", summary.caseCode(),
                        "orderId", summary.orderId().toString(),
                        "basis", basis));

        return loadDetail(caseId, true);
    }

    @Transactional
    public SupportCaseDetailResponse resolveByAdmin(UUID caseId, ResolveSupportCaseRequest request) {
        CurrentActor actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        String resolutionType = normalizeEnum(
                request == null ? null : request.resolutionType(),
                VALID_RESOLUTIONS,
                "resolutionType");
        String resolutionSummary = requireText(request == null ? null : request.resolutionSummary(), 5, 3000, "resolutionSummary");
        boolean closeImmediately = request != null && Boolean.TRUE.equals(request.closeCase());
        String nextStatus = closeImmediately ? "CLOSED" : "RESOLVED";
        Instant now = clock.now();

        jdbc.update(
                """
                update support_cases
                set status = ?,
                    resolution_type = ?,
                    resolution_summary = ?,
                    resolved_by_user_id = ?,
                    resolved_at = ?,
                    assigned_staff_user_id = coalesce(assigned_staff_user_id, ?),
                    version = version + 1,
                    updated_at = ?
                where id = ?
                """,
                nextStatus,
                resolutionType,
                resolutionSummary,
                actor.userId(),
                Timestamp.from(now),
                actor.userId(),
                Timestamp.from(now),
                caseId);

        insertMessage(
                caseId,
                actor.userId(),
                "SUPPORT",
                "PUBLIC",
                "[Kết quả xử lý CSKH — " + resolutionLabelVi(resolutionType) + "] " + resolutionSummary,
                now);

        insertEvent(
                caseId,
                "CASE_RESOLVED",
                actor.userId(),
                "SUPPORT",
                summary.status(),
                nextStatus,
                "CSKH đã chốt kết quả xử lý: " + resolutionLabelVi(resolutionType) + ".",
                Map.of("resolutionType", resolutionType),
                now);

        audit.securityEvent(
                actor.userId(),
                "SUPPORT_CASE_RESOLVED",
                "SUPPORT_CASE",
                caseId,
                requestIds.current(),
                Map.of(
                        "caseCode", summary.caseCode(),
                        "orderId", summary.orderId().toString(),
                        "resolutionType", resolutionType,
                        "status", nextStatus));

        return loadDetail(caseId, true);
    }

    // =========================================================================
    // Policy Evaluation (POL-03 — Exact /policies/returns windows & timestamps)
    // =========================================================================

    PolicyEvaluation evaluatePolicyWindow(OrderContext order, Instant now) {
        String group = determinePolicyGroup(order);
        int windowHours = switch (group) {
            case "FRESH_FOOD" -> 2;
            case "RESALE" -> 48;
            case "SERVICE" -> 24;
            default -> 168; // GROCERY_HOME: 7 days
        };

        AnchorInfo anchor = resolveBusinessAnchor(order, group);
        if (anchor == null) {
            return new PolicyEvaluation(
                    group,
                    policyGroupLabelVi(group),
                    windowHours,
                    policyConditionVi(group),
                    null,
                    null,
                    null,
                    "MISSING_TIMESTAMP",
                    true,
                    true,
                    "Đơn hàng chưa có mốc nhận hàng hoặc thực hiện dịch vụ trên hệ thống. Yêu cầu sẽ được chuyển CSKH xem xét thủ công (không tự từ chối theo ngày tạo đơn).");
        }

        Instant deadline = anchor.timestamp().plus(Duration.ofHours(windowHours));
        if (!now.isAfter(deadline)) {
            return new PolicyEvaluation(
                    group,
                    policyGroupLabelVi(group),
                    windowHours,
                    policyConditionVi(group),
                    anchor.type(),
                    anchor.timestamp(),
                    deadline,
                    "WITHIN_WINDOW",
                    true,
                    false,
                    "Trong thời hạn khiếu nại theo chính sách (" + policyGroupLabelVi(group) + ").");
        }

        return new PolicyEvaluation(
                group,
                policyGroupLabelVi(group),
                windowHours,
                policyConditionVi(group),
                anchor.type(),
                anchor.timestamp(),
                deadline,
                "OUTSIDE_WINDOW",
                false,
                false,
                "Đã quá thời hạn gửi khiếu nại cho nhóm " + policyGroupLabelVi(group) + " (" + formatWindowVi(windowHours) + ").");
    }

    private String determinePolicyGroup(OrderContext order) {
        if ("SERVICE".equalsIgnoreCase(order.orderType())) {
            return "SERVICE";
        }
        List<ItemPolicyMeta> metas = jdbc.query(
                """
                select
                    ci.listing_kind,
                    c.slug as category_slug,
                    pc.slug as parent_slug,
                    oi.item_snapshot::text as snapshot_text
                from order_items oi
                left join catalog_items ci on ci.id = oi.catalog_item_id
                left join categories c on c.id = ci.primary_category_id
                left join categories pc on pc.id = c.parent_id
                where oi.order_id = ?
                """,
                (rs, idx) -> new ItemPolicyMeta(
                        rs.getString("listing_kind"),
                        rs.getString("category_slug"),
                        rs.getString("parent_slug"),
                        rs.getString("snapshot_text")),
                order.orderId());

        for (ItemPolicyMeta m : metas) {
            if ("RESALE".equalsIgnoreCase(m.listingKind())
                    || (m.snapshotText() != null && m.snapshotText().contains("\"RESALE\""))) {
                return "RESALE";
            }
        }
        for (ItemPolicyMeta m : metas) {
            if (isFreshFoodSlug(m.categorySlug()) || isFreshFoodSlug(m.parentSlug())) {
                return "FRESH_FOOD";
            }
        }
        return "GROCERY_HOME";
    }

    private boolean isFreshFoodSlug(String slug) {
        if (slug == null || slug.isBlank()) {
            return false;
        }
        String lower = slug.toLowerCase(Locale.ROOT);
        for (String kw : FRESH_FOOD_SLUG_KEYWORDS) {
            if (lower.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    private AnchorInfo resolveBusinessAnchor(OrderContext order, String policyGroup) {
        if ("SERVICE".equals(policyGroup)) {
            Instant performed = jdbc.query(
                    "select provider_marked_performed_at from service_fulfillments where order_id = ?",
                    rs -> rs.next() && rs.getTimestamp(1) != null ? rs.getTimestamp(1).toInstant() : null,
                    order.orderId());
            if (performed != null) {
                return new AnchorInfo("PROVIDER_MARKED_PERFORMED", performed);
            }
            AnchorInfo ev = queryLatestOrderEventAnchor(
                    order.orderId(),
                    List.of("PROVIDER_MARKED_PERFORMED", "BUYER_CONFIRMED_SERVICE_COMPLETED"));
            if (ev != null) {
                return ev;
            }
            if ("COMPLETED".equals(order.status()) && order.completedAt() != null) {
                return new AnchorInfo("ORDER_COMPLETED_AT", order.completedAt());
            }
            return null;
        }

        // PRODUCT (FRESH_FOOD, GROCERY_HOME, RESALE) -> received timestamp ONLY (NEVER created_at!)
        AnchorInfo receivedEvent = queryLatestOrderEventAnchor(
                order.orderId(),
                List.of("BUYER_CONFIRMED_RECEIVED", "ORDER_AUTO_COMPLETED"));
        if (receivedEvent != null) {
            return receivedEvent;
        }
        if ("COMPLETED".equals(order.status()) && order.completedAt() != null) {
            return new AnchorInfo("ORDER_COMPLETED_AT", order.completedAt());
        }
        return null;
    }

    private AnchorInfo queryLatestOrderEventAnchor(UUID orderId, List<String> eventTypes) {
        String placeholders = String.join(",", eventTypes.stream().map(e -> "?").toList());
        List<Object> args = new ArrayList<>();
        args.add(orderId);
        args.addAll(eventTypes);
        return jdbc.query(
                "select event_type, created_at from order_events where order_id = ? and event_type in ("
                        + placeholders + ") order by created_at desc, id desc limit 1",
                rs -> rs.next()
                        ? new AnchorInfo(rs.getString("event_type"), rs.getTimestamp("created_at").toInstant())
                        : null,
                args.toArray());
    }

    // =========================================================================
    // Data Helpers
    // =========================================================================

    private OrderContext loadOrderContext(UUID orderId) {
        OrderContext ctx = jdbc.query(
                """
                select id, order_code, order_type, status, buyer_user_id, merchant_profile_id,
                       merchant_location_id, completed_at
                from orders
                where id = ?
                """,
                rs -> rs.next()
                        ? new OrderContext(
                                rs.getObject("id", UUID.class),
                                rs.getString("order_code"),
                                rs.getString("order_type"),
                                rs.getString("status"),
                                rs.getObject("buyer_user_id", UUID.class),
                                rs.getObject("merchant_profile_id", UUID.class),
                                rs.getObject("merchant_location_id", UUID.class),
                                rs.getTimestamp("completed_at") == null ? null : rs.getTimestamp("completed_at").toInstant())
                        : null,
                orderId);
        if (ctx == null) {
            throw notFound("Order not found.");
        }
        return ctx;
    }

    private UUID findActiveCaseId(UUID orderId) {
        return jdbc.query(
                """
                select id from support_cases
                where order_id = ?
                  and status in ('OPEN', 'WAITING_SELLER', 'SELLER_RESPONDED', 'IN_REVIEW')
                limit 1
                """,
                rs -> rs.next() ? rs.getObject("id", UUID.class) : null,
                orderId);
    }

    private SupportCaseSummaryResponse loadSummaryOrThrow(UUID caseId) {
        List<SupportCaseSummaryResponse> list = querySummaries("where sc.id = ?", List.of(caseId));
        if (list.isEmpty()) {
            throw notFound("Support case not found.");
        }
        return list.getFirst();
    }

    private List<SupportCaseSummaryResponse> querySummaries(String whereClause, List<Object> args) {
        String sql = """
                select
                    sc.*,
                    bu.display_name as buyer_name,
                    mp.name as merchant_name,
                    o.status as order_status,
                    o.payment_method,
                    o.subtotal,
                    o.shipping_fee_type,
                    o.shipping_fee,
                    o.known_total,
                    o.total_amount,
                    ru.display_name as resolved_by_name,
                    rau.display_name as refund_agreed_by_name,
                    rcu.display_name as refund_confirmed_by_name
                from support_cases sc
                join orders o on o.id = sc.order_id
                join users bu on bu.id = sc.buyer_user_id
                join merchant_profiles mp on mp.id = sc.merchant_profile_id
                left join users ru on ru.id = sc.resolved_by_user_id
                left join users rau on rau.id = sc.refund_agreed_by_user_id
                left join users rcu on rcu.id = sc.refund_confirmed_by_user_id
                """ + " " + whereClause + " order by sc.updated_at desc, sc.id desc limit 100";

        return jdbc.query(sql, (rs, idx) -> new SupportCaseSummaryResponse(
                rs.getObject("id", UUID.class),
                rs.getString("case_code"),
                rs.getObject("order_id", UUID.class),
                rs.getString("order_code"),
                rs.getString("order_status"),
                rs.getString("payment_method"),
                rs.getLong("subtotal"),
                rs.getString("shipping_fee_type"),
                rs.getObject("shipping_fee") == null ? null : rs.getLong("shipping_fee"),
                rs.getLong("known_total"),
                rs.getObject("total_amount") == null ? null : rs.getLong("total_amount"),
                rs.getObject("buyer_user_id", UUID.class),
                rs.getString("buyer_name"),
                rs.getObject("merchant_profile_id", UUID.class),
                rs.getString("merchant_name"),
                rs.getString("policy_group"),
                policyGroupLabelVi(rs.getString("policy_group")),
                rs.getInt("policy_window_hours"),
                rs.getString("policy_anchor_type"),
                toInstant(rs.getTimestamp("policy_anchor_at")),
                toInstant(rs.getTimestamp("policy_deadline_at")),
                rs.getString("window_status"),
                rs.getBoolean("manual_review_required"),
                rs.getString("category"),
                rs.getString("subject"),
                rs.getString("description"),
                rs.getString("evidence_notes"),
                rs.getString("requested_remedy"),
                rs.getString("status"),
                rs.getString("resolution_type"),
                rs.getString("resolution_summary"),
                rs.getObject("resolved_by_user_id", UUID.class),
                rs.getString("resolved_by_name"),
                toInstant(rs.getTimestamp("resolved_at")),
                rs.getObject("refund_agreed_amount_vnd") == null ? null : rs.getLong("refund_agreed_amount_vnd"),
                rs.getObject("refund_agreed_by_user_id", UUID.class),
                rs.getString("refund_agreed_by_name"),
                toInstant(rs.getTimestamp("refund_agreed_at")),
                rs.getString("refund_agreed_basis"),
                rs.getObject("refund_confirmed_by_user_id", UUID.class),
                rs.getString("refund_confirmed_by_name"),
                toInstant(rs.getTimestamp("refund_confirmed_at")),
                rs.getString("refund_confirmed_basis"),
                rs.getLong("version"),
                toInstant(rs.getTimestamp("created_at")),
                toInstant(rs.getTimestamp("updated_at"))), args.toArray());
    }

    private SupportCaseDetailResponse loadDetail(UUID caseId, boolean includeInternal) {
        SupportCaseSummaryResponse summary = loadSummaryOrThrow(caseId);
        String msgSql = """
                select m.id, m.sender_user_id, u.display_name as sender_name, m.sender_role,
                       m.visibility, m.body, m.created_at
                from support_case_messages m
                join users u on u.id = m.sender_user_id
                where m.case_id = ?
                """ + (includeInternal ? "" : " and m.visibility = 'PUBLIC'")
                + " order by m.created_at asc, m.id asc";

        List<SupportCaseMessageResponse> messages = jdbc.query(
                msgSql,
                (rs, idx) -> new SupportCaseMessageResponse(
                        rs.getObject("id", UUID.class),
                        rs.getObject("sender_user_id", UUID.class),
                        rs.getString("sender_name"),
                        rs.getString("sender_role"),
                        rs.getString("visibility"),
                        rs.getString("body"),
                        toInstant(rs.getTimestamp("created_at"))),
                caseId);

        String evtSql = """
                select e.id, e.event_type, e.actor_user_id, u.display_name as actor_name,
                       e.actor_role, e.from_status, e.to_status, e.summary, e.created_at
                from support_case_events e
                left join users u on u.id = e.actor_user_id
                where e.case_id = ?
                """ + (includeInternal ? "" : " and e.event_type <> 'INTERNAL_NOTE_ADDED'")
                + " order by e.created_at asc, e.id asc";

        List<SupportCaseEventResponse> events = jdbc.query(
                evtSql,
                (rs, idx) -> new SupportCaseEventResponse(
                        rs.getObject("id", UUID.class),
                        rs.getString("event_type"),
                        rs.getObject("actor_user_id", UUID.class),
                        rs.getString("actor_name"),
                        rs.getString("actor_role"),
                        rs.getString("from_status"),
                        rs.getString("to_status"),
                        rs.getString("summary"),
                        toInstant(rs.getTimestamp("created_at"))),
                caseId);

        return new SupportCaseDetailResponse(summary, messages, events);
    }

    private void insertMessage(UUID caseId, UUID senderUserId, String senderRole, String visibility, String body, Instant now) {
        jdbc.update(
                """
                insert into support_case_messages (id, case_id, sender_user_id, sender_role, visibility, body, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """,
                ids.generate(),
                caseId,
                senderUserId,
                senderRole,
                visibility,
                body,
                Timestamp.from(now));
    }

    private void insertEvent(
            UUID caseId,
            String eventType,
            UUID actorUserId,
            String actorRole,
            String fromStatus,
            String toStatus,
            String summary,
            Map<String, Object> metadata,
            Instant now) {
        String metaJson;
        try {
            metaJson = OBJECT_MAPPER.writeValueAsString(metadata == null ? Map.of() : metadata);
        } catch (JsonProcessingException e) {
            metaJson = "{}";
        }
        jdbc.update(
                """
                insert into support_case_events (
                    id, case_id, event_type, actor_user_id, actor_role, from_status, to_status, summary, metadata, created_at
                ) values (?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?)
                """,
                ids.generate(),
                caseId,
                eventType,
                actorUserId,
                actorRole,
                fromStatus,
                toStatus,
                summary,
                metaJson,
                Timestamp.from(now));
    }

    private void touchCase(UUID caseId, String nextStatus, Instant now) {
        if (nextStatus != null) {
            jdbc.update(
                    "update support_cases set status = ?, version = version + 1, updated_at = ? where id = ?",
                    nextStatus,
                    Timestamp.from(now),
                    caseId);
        } else {
            jdbc.update(
                    "update support_cases set version = version + 1, updated_at = ? where id = ?",
                    Timestamp.from(now),
                    caseId);
        }
    }

    private static String generateCaseCode(UUID caseId, Instant now) {
        String suffix = caseId.toString().replace("-", "").substring(26).toUpperCase(Locale.ROOT);
        return "SUP-" + CODE_DATE.format(now) + "-" + suffix;
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    private static String policyGroupLabelVi(String group) {
        return switch (group) {
            case "FRESH_FOOD" -> "Thực phẩm tươi & đồ ăn";
            case "RESALE" -> "Đồ thanh lý chọn lọc";
            case "SERVICE" -> "Dịch vụ tận nơi";
            default -> "Tạp hóa & đồ gia dụng";
        };
    }

    private static String policyConditionVi(String group) {
        return switch (group) {
            case "FRESH_FOOD" -> "Hỏng, sai món hoặc thiếu định lượng (trong 2 giờ sau nhận)";
            case "RESALE" -> "Sai lệch rõ rệt so với mô tả tình trạng (trong 48 giờ sau nhận)";
            case "SERVICE" -> "Chưa hoàn tất đúng hạng mục gói đã đặt (trong 24 giờ sau thực hiện)";
            default -> "Còn nguyên tem/nhãn hoặc lỗi sản xuất (trong 7 ngày sau nhận)";
        };
    }

    private static String formatWindowVi(int hours) {
        return switch (hours) {
            case 2 -> "2 giờ sau nhận hàng";
            case 24 -> "24 giờ sau thực hiện dịch vụ";
            case 48 -> "48 giờ sau nhận hàng";
            default -> "7 ngày sau nhận hàng";
        };
    }

    private static String remedyLabelVi(String remedy) {
        return switch (remedy) {
            case "EXCHANGE" -> "Đổi hàng";
            case "REDO_SERVICE" -> "Làm lại dịch vụ";
            case "DIRECT_REFUND" -> "Hoàn tiền trực tiếp";
            default -> "CSKH hỗ trợ xem xét";
        };
    }

    private static String resolutionLabelVi(String resolution) {
        return switch (resolution) {
            case "EXCHANGE" -> "Đổi hàng trực tiếp";
            case "REDO_SERVICE" -> "Làm lại dịch vụ";
            case "DIRECT_REFUND" -> "Hoàn tiền trực tiếp bởi cửa hàng";
            case "REJECTED" -> "Từ chối khiếu nại";
            default -> "Đóng hồ sơ không phát sinh xử lý";
        };
    }

    private static String normalizeEnum(String raw, Set<String> allowed, String field) {
        if (raw == null || raw.isBlank()) {
            throw invalid(field + " is required.");
        }
        String norm = raw.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(norm)) {
            throw invalid(field + " is invalid: " + raw);
        }
        return norm;
    }

    private static String requireText(String raw, int min, int max, String field) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.length() < min || trimmed.length() > max) {
            throw invalid(field + " must be between " + min + " and " + max + " characters.");
        }
        return trimmed;
    }

    private static String trimOrNull(String raw, int max) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String t = raw.trim();
        if (t.length() > max) {
            throw invalid("Field exceeds max length " + max);
        }
        return t;
    }

    private static ApiException invalid(String msg) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, msg);
    }

    private static ApiException notFound(String msg) {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, msg);
    }

    private record OrderContext(
            UUID orderId,
            String orderCode,
            String orderType,
            String status,
            UUID buyerUserId,
            UUID merchantProfileId,
            UUID merchantLocationId,
            Instant completedAt) {}

    private record ItemPolicyMeta(String listingKind, String categorySlug, String parentSlug, String snapshotText) {}

    private record AnchorInfo(String type, Instant timestamp) {}

    record PolicyEvaluation(
            String policyGroup,
            String policyGroupLabelVi,
            int policyWindowHours,
            String policyConditionVi,
            String anchorType,
            Instant anchorAt,
            Instant deadlineAt,
            String windowStatus,
            boolean eligible,
            boolean manualReviewRequired,
            String reasonVi) {}

    public record ComplaintEligibilityResponse(
            UUID orderId,
            String orderCode,
            String policyGroup,
            String policyGroupLabelVi,
            int policyWindowHours,
            String policyConditionVi,
            String policyAnchorType,
            Instant policyAnchorAt,
            Instant policyDeadlineAt,
            String windowStatus,
            boolean eligible,
            boolean manualReviewRequired,
            String reasonVi,
            UUID activeCaseId) {}

    public record OpenSupportCaseRequest(
            UUID orderId,
            String category,
            String subject,
            String description,
            String evidenceNotes,
            String requestedRemedy) {}

    public record ReplySupportCaseRequest(String body) {}

    public record SellerRespondRequest(String body, String proposedRemedy) {}

    public record AdminMessageRequest(String body, Boolean internalNote) {}

    public record RefundAgreementRequest(Long amountVnd, String basis) {}

    public record RefundConfirmationRequest(String basis) {}

    public record ResolveSupportCaseRequest(String resolutionType, String resolutionSummary, Boolean closeCase) {}

    public record SupportCaseSummaryResponse(
            UUID id,
            String caseCode,
            UUID orderId,
            String orderCode,
            String orderStatus,
            String paymentMethod,
            long orderSubtotalVnd,
            String shippingFeeType,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long shippingFeeVnd,
            long orderKnownTotalVnd,
            @JsonInclude(JsonInclude.Include.ALWAYS) Long orderTotalVnd,
            UUID buyerUserId,
            String buyerName,
            UUID merchantProfileId,
            String merchantName,
            String policyGroup,
            String policyGroupLabelVi,
            int policyWindowHours,
            @JsonInclude(JsonInclude.Include.ALWAYS) String policyAnchorType,
            @JsonInclude(JsonInclude.Include.ALWAYS) Instant policyAnchorAt,
            @JsonInclude(JsonInclude.Include.ALWAYS) Instant policyDeadlineAt,
            String windowStatus,
            boolean manualReviewRequired,
            String category,
            String subject,
            String description,
            String evidenceNotes,
            String requestedRemedy,
            String status,
            String resolutionType,
            String resolutionSummary,
            UUID resolvedByUserId,
            String resolvedByName,
            Instant resolvedAt,
            Long refundAgreedAmountVnd,
            UUID refundAgreedByUserId,
            String refundAgreedByName,
            Instant refundAgreedAt,
            String refundAgreedBasis,
            UUID refundConfirmedByUserId,
            String refundConfirmedByName,
            Instant refundConfirmedAt,
            String refundConfirmedBasis,
            long version,
            Instant createdAt,
            Instant updatedAt) {}

    public record SupportCaseMessageResponse(
            UUID id,
            UUID senderUserId,
            String senderName,
            String senderRole,
            String visibility,
            String body,
            Instant createdAt) {}

    public record SupportCaseEventResponse(
            UUID id,
            String eventType,
            UUID actorUserId,
            String actorName,
            String actorRole,
            String fromStatus,
            String toStatus,
            String summary,
            Instant createdAt) {}

    public record SupportCaseDetailResponse(
            SupportCaseSummaryResponse supportCase,
            List<SupportCaseMessageResponse> messages,
            List<SupportCaseEventResponse> events) {}
}
