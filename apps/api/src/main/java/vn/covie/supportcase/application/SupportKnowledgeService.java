package vn.covie.supportcase.application;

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
import vn.covie.admin.security.AdminGroup;
import vn.covie.audit.AuditLogWriter;
import vn.covie.shared.id.UuidV7Generator;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

/**
 * Manages live Support FAQs (K06, publicly readable on storefront/returns)
 * and CSKH Canned Replies (K07, usable inside /admin/support).
 */
@Service
public class SupportKnowledgeService {
    private final JdbcTemplate jdbc;
    private final AdminAccessPolicy adminAccess;
    private final AuditLogWriter audit;
    private final UuidV7Generator ids;
    private final AppClock clock;
    private final RequestIdAccessor requestIds;

    public SupportKnowledgeService(
            JdbcTemplate jdbc,
            AdminAccessPolicy adminAccess,
            AuditLogWriter audit,
            UuidV7Generator ids,
            AppClock clock,
            RequestIdAccessor requestIds) {
        this.jdbc = jdbc;
        this.adminAccess = adminAccess;
        this.audit = audit;
        this.ids = ids;
        this.clock = clock;
        this.requestIds = requestIds;
    }

    @Transactional(readOnly = true)
    public List<SupportFaqResponse> listPublicFaqs() {
        return jdbc.query(
                """
                select id, category, question, answer, published, sort_order, version, updated_at
                from support_faqs
                where published = true
                order by sort_order asc, created_at asc
                """,
                (rs, idx) -> mapFaq(rs));
    }

    @Transactional(readOnly = true)
    public List<SupportFaqResponse> listAdminFaqs() {
        adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        return jdbc.query(
                """
                select id, category, question, answer, published, sort_order, version, updated_at
                from support_faqs
                order by sort_order asc, created_at asc
                """,
                (rs, idx) -> mapFaq(rs));
    }

    @Transactional
    public SupportFaqResponse createFaq(SupportFaqRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        String category = requireText(request == null ? null : request.category(), 2, 32, "category").toUpperCase(Locale.ROOT);
        String question = requireText(request == null ? null : request.question(), 5, 240, "question");
        String answer = requireText(request == null ? null : request.answer(), 5, 4000, "answer");
        boolean published = request == null || request.published() == null || request.published();
        int sortOrder = request == null || request.sortOrder() == null ? 0 : request.sortOrder();
        UUID id = ids.generate();
        Instant now = clock.now();
        Timestamp ts = Timestamp.from(now);

        jdbc.update(
                """
                insert into support_faqs (id, category, question, answer, published, sort_order, version, updated_by_user_id, created_at, updated_at)
                values (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                """,
                id, category, question, answer, published, sortOrder, actor.userId(), ts, ts);

        audit.securityEvent(actor.userId(), "SUPPORT_FAQ_CREATED", "SUPPORT_FAQ", id, requestIds.current(),
                Map.of("category", category, "published", published));
        return new SupportFaqResponse(id, category, question, answer, published, sortOrder, 0L, now);
    }

    @Transactional
    public SupportFaqResponse updateFaq(UUID id, SupportFaqRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        String category = requireText(request == null ? null : request.category(), 2, 32, "category").toUpperCase(Locale.ROOT);
        String question = requireText(request == null ? null : request.question(), 5, 240, "question");
        String answer = requireText(request == null ? null : request.answer(), 5, 4000, "answer");
        boolean published = request == null || request.published() == null || request.published();
        int sortOrder = request == null || request.sortOrder() == null ? 0 : request.sortOrder();
        Instant now = clock.now();

        int updated = jdbc.update(
                """
                update support_faqs
                set category = ?, question = ?, answer = ?, published = ?, sort_order = ?,
                    version = version + 1, updated_by_user_id = ?, updated_at = ?
                where id = ?
                """,
                category, question, answer, published, sortOrder, actor.userId(), Timestamp.from(now), id);
        if (updated == 0) {
            throw notFound("FAQ not found.");
        }
        audit.securityEvent(actor.userId(), "SUPPORT_FAQ_UPDATED", "SUPPORT_FAQ", id, requestIds.current(),
                Map.of("category", category, "published", published));
        return jdbc.queryForObject(
                "select id, category, question, answer, published, sort_order, version, updated_at from support_faqs where id = ?",
                (rs, idx) -> mapFaq(rs),
                id);
    }

    @Transactional
    public void deleteFaq(UUID id) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        int deleted = jdbc.update("delete from support_faqs where id = ?", id);
        if (deleted == 0) {
            throw notFound("FAQ not found.");
        }
        audit.securityEvent(actor.userId(), "SUPPORT_FAQ_DELETED", "SUPPORT_FAQ", id, requestIds.current(), Map.of());
    }

    @Transactional(readOnly = true)
    public List<CannedReplyResponse> listCannedReplies() {
        adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        return jdbc.query(
                """
                select id, code, title, category, body, active, version, updated_at
                from support_canned_replies
                order by active desc, category asc, title asc
                """,
                (rs, idx) -> mapCanned(rs));
    }

    @Transactional
    public CannedReplyResponse createCannedReply(CannedReplyRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        String code = requireText(request == null ? null : request.code(), 2, 48, "code").toUpperCase(Locale.ROOT);
        String title = requireText(request == null ? null : request.title(), 3, 160, "title");
        String category = requireText(request == null ? null : request.category(), 2, 32, "category").toUpperCase(Locale.ROOT);
        String body = requireText(request == null ? null : request.body(), 5, 4000, "body");
        boolean active = request == null || request.active() == null || request.active();
        UUID id = ids.generate();
        Instant now = clock.now();
        Timestamp ts = Timestamp.from(now);

        try {
            jdbc.update(
                    """
                    insert into support_canned_replies (id, code, title, category, body, active, version, updated_by_user_id, created_at, updated_at)
                    values (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                    """,
                    id, code, title, category, body, active, actor.userId(), ts, ts);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Mã mẫu phản hồi đã tồn tại.");
        }

        audit.securityEvent(actor.userId(), "SUPPORT_CANNED_REPLY_CREATED", "SUPPORT_CANNED_REPLY", id, requestIds.current(),
                Map.of("code", code));
        return new CannedReplyResponse(id, code, title, category, body, active, 0L, now);
    }

    @Transactional
    public CannedReplyResponse updateCannedReply(UUID id, CannedReplyRequest request) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        String code = requireText(request == null ? null : request.code(), 2, 48, "code").toUpperCase(Locale.ROOT);
        String title = requireText(request == null ? null : request.title(), 3, 160, "title");
        String category = requireText(request == null ? null : request.category(), 2, 32, "category").toUpperCase(Locale.ROOT);
        String body = requireText(request == null ? null : request.body(), 5, 4000, "body");
        boolean active = request == null || request.active() == null || request.active();
        Instant now = clock.now();

        int updated;
        try {
            updated = jdbc.update(
                    """
                    update support_canned_replies
                    set code = ?, title = ?, category = ?, body = ?, active = ?,
                        version = version + 1, updated_by_user_id = ?, updated_at = ?
                    where id = ?
                    """,
                    code, title, category, body, active, actor.userId(), Timestamp.from(now), id);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Mã mẫu phản hồi đã tồn tại.");
        }
        if (updated == 0) {
            throw notFound("Canned reply not found.");
        }
        audit.securityEvent(actor.userId(), "SUPPORT_CANNED_REPLY_UPDATED", "SUPPORT_CANNED_REPLY", id, requestIds.current(),
                Map.of("code", code));
        return jdbc.queryForObject(
                "select id, code, title, category, body, active, version, updated_at from support_canned_replies where id = ?",
                (rs, idx) -> mapCanned(rs),
                id);
    }

    @Transactional
    public void deleteCannedReply(UUID id) {
        var actor = adminAccess.requireAnyGroup(AdminGroup.SUPPORT);
        int deleted = jdbc.update("delete from support_canned_replies where id = ?", id);
        if (deleted == 0) {
            throw notFound("Canned reply not found.");
        }
        audit.securityEvent(actor.userId(), "SUPPORT_CANNED_REPLY_DELETED", "SUPPORT_CANNED_REPLY", id, requestIds.current(), Map.of());
    }

    private static SupportFaqResponse mapFaq(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new SupportFaqResponse(
                rs.getObject("id", UUID.class),
                rs.getString("category"),
                rs.getString("question"),
                rs.getString("answer"),
                rs.getBoolean("published"),
                rs.getInt("sort_order"),
                rs.getLong("version"),
                rs.getTimestamp("updated_at").toInstant());
    }

    private static CannedReplyResponse mapCanned(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new CannedReplyResponse(
                rs.getObject("id", UUID.class),
                rs.getString("code"),
                rs.getString("title"),
                rs.getString("category"),
                rs.getString("body"),
                rs.getBoolean("active"),
                rs.getLong("version"),
                rs.getTimestamp("updated_at").toInstant());
    }

    private static String requireText(String raw, int min, int max, String field) {
        String t = raw == null ? "" : raw.trim();
        if (t.length() < min || t.length() > max) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY,
                    field + " must be between " + min + " and " + max + " characters.");
        }
        return t;
    }

    private static ApiException notFound(String msg) {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, msg);
    }

    public record SupportFaqRequest(String category, String question, String answer, Boolean published, Integer sortOrder) {}
    public record SupportFaqResponse(UUID id, String category, String question, String answer, boolean published, int sortOrder, long version, Instant updatedAt) {}
    public record CannedReplyRequest(String code, String title, String category, String body, Boolean active) {}
    public record CannedReplyResponse(UUID id, String code, String title, String category, String body, boolean active, long version, Instant updatedAt) {}
}
