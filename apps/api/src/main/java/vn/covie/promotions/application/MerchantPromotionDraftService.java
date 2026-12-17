package vn.covie.promotions.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.audit.AuditLogWriter;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.merchants.security.MerchantCapability;
import vn.covie.shared.id.UuidV7Generator;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

/**
 * Merchant-funded promotion drafts (POL-04):
 * - Funding source is strictly MERCHANT_ONLY and platformBudgetVnd is strictly 0.
 * - Draft-only: checkout code application & bulk marketing broadcasts remain DEFERRED per POL-04.
 * - Strict merchant isolation via MerchantAccessPolicy (other merchants receive 404).
 */
@Service
public class MerchantPromotionDraftService {
    private final JdbcTemplate jdbc;
    private final MerchantAccessPolicy merchantAccess;
    private final AdminAccessPolicy adminAccess;
    private final AuditLogWriter audit;
    private final UuidV7Generator ids;
    private final AppClock clock;
    private final RequestIdAccessor requestIds;

    public MerchantPromotionDraftService(
            JdbcTemplate jdbc,
            MerchantAccessPolicy merchantAccess,
            AdminAccessPolicy adminAccess,
            AuditLogWriter audit,
            UuidV7Generator ids,
            AppClock clock,
            RequestIdAccessor requestIds) {
        this.jdbc = jdbc;
        this.merchantAccess = merchantAccess;
        this.adminAccess = adminAccess;
        this.audit = audit;
        this.ids = ids;
        this.clock = clock;
        this.requestIds = requestIds;
    }

    @Transactional(readOnly = true)
    public List<PromotionDraftResponse> listForMerchant(UUID merchantId) {
        merchantAccess.require(merchantId, MerchantCapability.VIEW_MERCHANT);
        return jdbc.query(
                """
                select d.*, mp.name as merchant_name
                from merchant_promotion_drafts d
                join merchant_profiles mp on mp.id = d.merchant_profile_id
                where d.merchant_profile_id = ?
                order by d.updated_at desc, d.id desc
                """,
                (rs, idx) -> mapRow(rs),
                merchantId);
    }

    @Transactional(readOnly = true)
    public List<PromotionDraftResponse> listForAdmin() {
        adminAccess.requireAnyAdminGroup();
        return jdbc.query(
                """
                select d.*, mp.name as merchant_name
                from merchant_promotion_drafts d
                join merchant_profiles mp on mp.id = d.merchant_profile_id
                order by d.updated_at desc, d.id desc
                limit 200
                """,
                (rs, idx) -> mapRow(rs));
    }

    @Transactional
    public PromotionDraftResponse create(UUID merchantId, PromotionDraftRequest request) {
        var access = merchantAccess.require(merchantId, MerchantCapability.EDIT_PROFILE);
        ValidatedDraft v = validate(request);
        UUID id = ids.generate();
        Instant now = clock.now();
        Timestamp ts = Timestamp.from(now);

        try {
            jdbc.update(
                    """
                    insert into merchant_promotion_drafts (
                        id, merchant_profile_id, code, title, description, discount_type, discount_value,
                        min_order_vnd, starts_at, ends_at, funding_source, platform_budget_vnd, status,
                        version, created_by_user_id, created_at, updated_at
                    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MERCHANT_ONLY', 0, 'DRAFT', 0, ?, ?, ?)
                    """,
                    id, merchantId, v.code(), v.title(), v.description(), v.discountType(), v.discountValue(),
                    v.minOrderVnd(), toTs(v.startsAt()), toTs(v.endsAt()), access.userId(), ts, ts);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT,
                    "Mã nháp khuyến mãi này đã tồn tại trong cửa hàng.");
        }

        audit.securityEvent(
                access.userId(),
                "MERCHANT_PROMOTION_DRAFT_CREATED",
                "MERCHANT_PROMOTION_DRAFT",
                id,
                requestIds.current(),
                Map.of(
                        "merchantId", merchantId.toString(),
                        "code", v.code(),
                        "fundingSource", "MERCHANT_ONLY",
                        "platformBudgetVnd", 0));

        return loadForMerchantOrThrow(merchantId, id);
    }

    @Transactional
    public PromotionDraftResponse update(UUID merchantId, UUID draftId, PromotionDraftRequest request) {
        var access = merchantAccess.require(merchantId, MerchantCapability.EDIT_PROFILE);
        loadForMerchantOrThrow(merchantId, draftId);
        ValidatedDraft v = validate(request);
        String status = request != null && "ARCHIVED".equalsIgnoreCase(request.status()) ? "ARCHIVED" : "DRAFT";
        Instant now = clock.now();

        try {
            int updated = jdbc.update(
                    """
                    update merchant_promotion_drafts
                    set code = ?, title = ?, description = ?, discount_type = ?, discount_value = ?,
                        min_order_vnd = ?, starts_at = ?, ends_at = ?, status = ?,
                        version = version + 1, updated_at = ?
                    where id = ? and merchant_profile_id = ?
                    """,
                    v.code(), v.title(), v.description(), v.discountType(), v.discountValue(),
                    v.minOrderVnd(), toTs(v.startsAt()), toTs(v.endsAt()), status,
                    Timestamp.from(now), draftId, merchantId);
            if (updated == 0) {
                throw notFound();
            }
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT,
                    "Mã nháp khuyến mãi bị trùng trong cửa hàng.");
        }

        audit.securityEvent(
                access.userId(),
                "MERCHANT_PROMOTION_DRAFT_UPDATED",
                "MERCHANT_PROMOTION_DRAFT",
                draftId,
                requestIds.current(),
                Map.of("merchantId", merchantId.toString(), "code", v.code(), "status", status));

        return loadForMerchantOrThrow(merchantId, draftId);
    }

    @Transactional
    public void delete(UUID merchantId, UUID draftId) {
        var access = merchantAccess.require(merchantId, MerchantCapability.EDIT_PROFILE);
        int deleted = jdbc.update(
                "delete from merchant_promotion_drafts where id = ? and merchant_profile_id = ?",
                draftId, merchantId);
        if (deleted == 0) {
            throw notFound();
        }
        audit.securityEvent(
                access.userId(),
                "MERCHANT_PROMOTION_DRAFT_DELETED",
                "MERCHANT_PROMOTION_DRAFT",
                draftId,
                requestIds.current(),
                Map.of("merchantId", merchantId.toString()));
    }

    private PromotionDraftResponse loadForMerchantOrThrow(UUID merchantId, UUID draftId) {
        PromotionDraftResponse found = jdbc.query(
                """
                select d.*, mp.name as merchant_name
                from merchant_promotion_drafts d
                join merchant_profiles mp on mp.id = d.merchant_profile_id
                where d.id = ? and d.merchant_profile_id = ?
                """,
                rs -> rs.next() ? mapRow(rs) : null,
                draftId, merchantId);
        if (found == null) {
            throw notFound();
        }
        return found;
    }

    private ValidatedDraft validate(PromotionDraftRequest req) {
        if (req == null) {
            throw invalid("Request body is required.");
        }
        String code = req.code() == null ? "" : req.code().trim().toUpperCase(Locale.ROOT);
        if (!code.matches("^[A-Z0-9_-]{3,40}$")) {
            throw invalid("Mã khuyến mãi dài 3–40 ký tự, chỉ gồm chữ in hoa, số, gạch ngang hoặc gạch dưới.");
        }
        String title = req.title() == null ? "" : req.title().trim();
        if (title.length() < 3 || title.length() > 160) {
            throw invalid("Tên chương trình phải dài 3–160 ký tự.");
        }
        String description = req.description() == null || req.description().isBlank() ? null : req.description().trim();
        if (description != null && description.length() > 1000) {
            throw invalid("Mô tả không vượt quá 1000 ký tự.");
        }
        String type = req.discountType() == null ? "" : req.discountType().trim().toUpperCase(Locale.ROOT);
        if (!"PERCENT".equals(type) && !"FIXED_VND".equals(type)) {
            throw invalid("discountType must be PERCENT or FIXED_VND.");
        }
        long value = req.discountValue() == null ? 0L : req.discountValue();
        if (value <= 0 || ("PERCENT".equals(type) && value > 100)) {
            throw invalid("Giá trị giảm không hợp lệ (1–100% hoặc > 0 ₫).");
        }
        long minOrder = req.minOrderVnd() == null ? 0L : req.minOrderVnd();
        if (minOrder < 0) {
            throw invalid("Đơn tối thiểu không được âm.");
        }
        if (req.startsAt() != null && req.endsAt() != null && req.endsAt().isBefore(req.startsAt())) {
            throw invalid("Thời điểm kết thúc phải sau thời điểm bắt đầu.");
        }
        return new ValidatedDraft(code, title, description, type, value, minOrder, req.startsAt(), req.endsAt());
    }

    private static PromotionDraftResponse mapRow(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new PromotionDraftResponse(
                rs.getObject("id", UUID.class),
                rs.getObject("merchant_profile_id", UUID.class),
                rs.getString("merchant_name"),
                rs.getString("code"),
                rs.getString("title"),
                rs.getString("description"),
                rs.getString("discount_type"),
                rs.getLong("discount_value"),
                rs.getLong("min_order_vnd"),
                toInstant(rs.getTimestamp("starts_at")),
                toInstant(rs.getTimestamp("ends_at")),
                rs.getString("funding_source"),
                rs.getLong("platform_budget_vnd"),
                rs.getString("status"),
                false, // checkoutApplicationEnabled is strictly false per POL-04
                rs.getLong("version"),
                toInstant(rs.getTimestamp("created_at")),
                toInstant(rs.getTimestamp("updated_at")));
    }

    private static Timestamp toTs(Instant i) {
        return i == null ? null : Timestamp.from(i);
    }

    private static Instant toInstant(Timestamp ts) {
        return ts == null ? null : ts.toInstant();
    }

    private static ApiException invalid(String msg) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, msg);
    }

    private static ApiException notFound() {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Promotion draft not found.");
    }

    private record ValidatedDraft(
            String code, String title, String description, String discountType,
            long discountValue, long minOrderVnd, Instant startsAt, Instant endsAt) {}

    public record PromotionDraftRequest(
            String code,
            String title,
            String description,
            String discountType,
            Long discountValue,
            Long minOrderVnd,
            Instant startsAt,
            Instant endsAt,
            String status) {}

    public record PromotionDraftResponse(
            UUID id,
            UUID merchantId,
            String merchantName,
            String code,
            String title,
            String description,
            String discountType,
            long discountValue,
            long minOrderVnd,
            Instant startsAt,
            Instant endsAt,
            String fundingSource,
            long platformBudgetVnd,
            String status,
            boolean checkoutApplicationEnabled,
            long version,
            Instant createdAt,
            Instant updatedAt) {}
}
