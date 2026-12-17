package vn.covie.admin.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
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
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.security.SystemRole;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

/**
 * Manages the fixed 4-group Admin RBAC assignments locked by POL-05:
 * SYSTEM_ADMIN, MODERATION, FINANCE, SUPPORT.
 */
@Service
public class AdminAccessGroupService {
    private final JdbcTemplate jdbc;
    private final AdminAccessPolicy access;
    private final AuditLogWriter audit;
    private final AppClock clock;
    private final RequestIdAccessor requestIds;

    public AdminAccessGroupService(
            JdbcTemplate jdbc,
            AdminAccessPolicy access,
            AuditLogWriter audit,
            AppClock clock,
            RequestIdAccessor requestIds) {
        this.jdbc = jdbc;
        this.access = access;
        this.audit = audit;
        this.clock = clock;
        this.requestIds = requestIds;
    }

    @Transactional(readOnly = true)
    public MyAdminAccessResponse myAccess() {
        CurrentActor actor = access.currentActor();
        Set<AdminGroup> groups = access.effectiveGroups(actor);
        List<String> sortedGroups = groups.stream()
                .map(Enum::name)
                .sorted(Comparator.naturalOrder())
                .toList();
        List<String> globalRoles = actor.globalRoles().stream()
                .map(Enum::name)
                .sorted(Comparator.naturalOrder())
                .toList();
        String financeRole = jdbc.query(
                "select finance_role from billing_finance_permissions where user_id = ?",
                rs -> rs.next() ? rs.getString(1) : null,
                actor.userId());
        return new MyAdminAccessResponse(
                actor.userId(),
                globalRoles,
                sortedGroups,
                groups.contains(AdminGroup.SYSTEM_ADMIN),
                financeRole);
    }

    @Transactional(readOnly = true)
    public List<AdminGroupMemberResponse> listMembers() {
        access.requireAdmin();
        List<MemberRow> users = jdbc.query(
                """
                select distinct
                    u.id,
                    u.display_name,
                    u.account_status,
                    (select ui.email_normalized from user_identities ui
                     where ui.user_id = u.id and ui.provider = 'EMAIL' limit 1) as email,
                    exists(select 1 from system_role_assignments sra
                           where sra.user_id = u.id and sra.role = 'ADMIN') as is_global_admin,
                    bfp.finance_role
                from users u
                left join system_role_assignments sra on sra.user_id = u.id and sra.role = 'ADMIN'
                left join admin_group_assignments aga on aga.user_id = u.id
                left join billing_finance_permissions bfp on bfp.user_id = u.id
                where u.deleted_at is null
                  and (sra.user_id is not null or aga.user_id is not null or bfp.user_id is not null)
                order by u.display_name asc, u.id asc
                """,
                (rs, idx) -> new MemberRow(
                        rs.getObject("id", UUID.class),
                        rs.getString("display_name"),
                        rs.getString("email"),
                        rs.getString("account_status"),
                        rs.getBoolean("is_global_admin"),
                        rs.getString("finance_role")));

        Map<UUID, List<String>> assignedMap = new LinkedHashMap<>();
        jdbc.query(
                "select user_id, group_code from admin_group_assignments order by group_code asc",
                rs -> {
                    UUID uid = rs.getObject("user_id", UUID.class);
                    assignedMap.computeIfAbsent(uid, k -> new ArrayList<>()).add(rs.getString("group_code"));
                });

        List<AdminGroupMemberResponse> out = new ArrayList<>(users.size());
        for (MemberRow row : users) {
            List<String> explicit = assignedMap.getOrDefault(row.userId(), List.of());
            boolean implicitLegacy = explicit.isEmpty() && row.isGlobalAdmin();
            List<String> effective = implicitLegacy
                    ? List.of("FINANCE", "MODERATION", "SUPPORT", "SYSTEM_ADMIN")
                    : explicit;
            out.add(new AdminGroupMemberResponse(
                    row.userId(),
                    row.displayName(),
                    row.email(),
                    row.accountStatus(),
                    row.isGlobalAdmin(),
                    implicitLegacy,
                    explicit,
                    effective,
                    row.financeRole()));
        }
        return out;
    }

    @Transactional
    public AdminGroupMemberResponse assignGroups(UUID targetUserId, Set<AdminGroup> requestedGroups, String reason) {
        CurrentActor actor = access.requireAdmin();
        if (targetUserId == null) {
            throw invalid("Target user is required.");
        }
        if (requestedGroups == null || requestedGroups.isEmpty()) {
            throw invalid("At least one fixed Admin group must be specified.");
        }

        Boolean activeUser = jdbc.queryForObject(
                "select exists(select 1 from users where id = ? and account_status = 'ACTIVE' and deleted_at is null)",
                Boolean.class,
                targetUserId);
        if (!Boolean.TRUE.equals(activeUser)) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Active target user was not found.");
        }

        // Prevent self-demotion from SYSTEM_ADMIN
        if (actor.userId().equals(targetUserId) && !requestedGroups.contains(AdminGroup.SYSTEM_ADMIN)) {
            throw invalid("Administrator cannot remove SYSTEM_ADMIN from their own account.");
        }

        // Prevent removing the last effective SYSTEM_ADMIN
        if (!requestedGroups.contains(AdminGroup.SYSTEM_ADMIN) && countOtherSystemAdmins(targetUserId) < 1) {
            throw invalid("At least one active SYSTEM_ADMIN account must remain.");
        }

        List<String> previousGroups = jdbc.queryForList(
                "select group_code from admin_group_assignments where user_id = ? order by group_code",
                String.class,
                targetUserId);

        Instant now = clock.now();
        Timestamp ts = Timestamp.from(now);
        jdbc.update("delete from admin_group_assignments where user_id = ?", targetUserId);
        List<String> sortedNew = requestedGroups.stream()
                .map(Enum::name)
                .sorted(Comparator.naturalOrder())
                .toList();
        for (String groupCode : sortedNew) {
            jdbc.update(
                    """
                    insert into admin_group_assignments (user_id, group_code, assigned_by_user_id, assigned_at, updated_at)
                    values (?, ?, ?, ?, ?)
                    """,
                    targetUserId,
                    groupCode,
                    actor.userId(),
                    ts,
                    ts);
        }

        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("targetUserId", targetUserId.toString());
        metadata.put("previousGroups", previousGroups);
        metadata.put("newGroups", sortedNew);
        if (reason != null && !reason.isBlank()) {
            metadata.put("reason", reason.trim());
        }
        audit.securityEvent(
                actor.userId(),
                "ADMIN_GROUPS_UPDATED",
                "ADMIN_GROUP_ASSIGNMENT",
                targetUserId,
                requestIds.current(),
                metadata);

        return listMembers().stream()
                .filter(m -> m.userId().equals(targetUserId))
                .findFirst()
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "User not found."));
    }

    @Transactional
    public void clearGroups(UUID targetUserId, String reason) {
        CurrentActor actor = access.requireAdmin();
        if (targetUserId == null) {
            throw invalid("Target user is required.");
        }
        if (actor.userId().equals(targetUserId)) {
            throw invalid("Administrator cannot clear their own group assignments.");
        }

        List<String> previousGroups = jdbc.queryForList(
                "select group_code from admin_group_assignments where user_id = ? order by group_code",
                String.class,
                targetUserId);
        if (previousGroups.isEmpty()) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "No explicit group assignment exists for this user.");
        }

        Boolean isGlobalAdmin = jdbc.queryForObject(
                "select exists(select 1 from system_role_assignments where user_id = ? and role = 'ADMIN')",
                Boolean.class,
                targetUserId);
        if (!Boolean.TRUE.equals(isGlobalAdmin)
                && previousGroups.contains(AdminGroup.SYSTEM_ADMIN.name())
                && countOtherSystemAdmins(targetUserId) < 1) {
            throw invalid("At least one active SYSTEM_ADMIN account must remain.");
        }

        jdbc.update("delete from admin_group_assignments where user_id = ?", targetUserId);
        Map<String, Object> metadata = new LinkedHashMap<>();
        metadata.put("targetUserId", targetUserId.toString());
        metadata.put("previousGroups", previousGroups);
        if (reason != null && !reason.isBlank()) {
            metadata.put("reason", reason.trim());
        }
        audit.securityEvent(
                actor.userId(),
                "ADMIN_GROUPS_CLEARED",
                "ADMIN_GROUP_ASSIGNMENT",
                targetUserId,
                requestIds.current(),
                metadata);
    }

    private long countOtherSystemAdmins(UUID excludedUserId) {
        Long count = jdbc.queryForObject(
                """
                select count(*)
                from users u
                where u.account_status = 'ACTIVE'
                  and u.deleted_at is null
                  and u.id <> ?
                  and (
                    exists(select 1 from admin_group_assignments aga
                           where aga.user_id = u.id and aga.group_code = 'SYSTEM_ADMIN')
                    or (
                      exists(select 1 from system_role_assignments sra
                             where sra.user_id = u.id and sra.role = 'ADMIN')
                      and not exists(select 1 from admin_group_assignments aga2 where aga2.user_id = u.id)
                    )
                  )
                """,
                Long.class,
                excludedUserId);
        return count == null ? 0L : count;
    }

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }

    private record MemberRow(
            UUID userId,
            String displayName,
            String email,
            String accountStatus,
            boolean isGlobalAdmin,
            String financeRole) {}

    public record MyAdminAccessResponse(
            UUID userId,
            List<String> globalRoles,
            List<String> adminGroups,
            boolean systemAdmin,
            String financeRole) {}

    public record AdminGroupMemberResponse(
            UUID userId,
            String displayName,
            String email,
            String accountStatus,
            boolean globalAdmin,
            boolean implicitLegacySystemAdmin,
            List<String> assignedGroups,
            List<String> effectiveGroups,
            String financeRole) {}

    public record FixedGroupDefinition(String code, String nameVi, String scopeVi, List<String> allowedCapabilities) {}

    public List<FixedGroupDefinition> fixedGroupDefinitions() {
        access.requireAnyAdminGroup();
        return List.of(
                new FixedGroupDefinition(
                        AdminGroup.SYSTEM_ADMIN.name(),
                        "Quản trị hệ thống",
                        "Toàn quyền hệ thống, cấu hình, bảo trì, quản trị danh mục/địa bàn, CMS và phân nhóm quyền cố định.",
                        List.of("SYSTEM_SETTINGS", "MAINTENANCE", "ACCESS_GROUPS", "FINANCE_ACCESS_ASSIGN", "CMS_SEO", "ALL_OPERATIONS")),
                new FixedGroupDefinition(
                        AdminGroup.MODERATION.name(),
                        "Kiểm duyệt",
                        "Xử lý hàng đợi kiểm duyệt tin đăng, bình luận, cửa hàng và gắn cờ nội dung vi phạm.",
                        List.of("MODERATION_QUEUE", "MODERATION_DECISION", "CATALOG_FLAG", "SOCIAL_COMMENT_MODERATION")),
                new FixedGroupDefinition(
                        AdminGroup.FINANCE.name(),
                        "Tài chính",
                        "Xem tổng quan tài chính, hóa đơn/gói thuê bao Seller Billing (tái sử dụng finance-access), báo cáo vận hành & xuất CSV.",
                        List.of("BILLING_READ", "BILLING_FINANCE_ACCESS", "OPERATIONAL_REPORTS_CSV", "ORDERS_READ")),
                new FixedGroupDefinition(
                        AdminGroup.SUPPORT.name(),
                        "Chăm sóc khách hàng (CSKH)",
                        "Tiếp nhận và xử lý khiếu nại đơn hàng theo chính sách đổi trả, quản lý FAQ và câu trả lời mẫu; không có quyền tài chính/hệ thống.",
                        List.of("SUPPORT_CASES_MANAGE", "SUPPORT_REFUND_TRACKING", "SUPPORT_FAQS_CRUD", "SUPPORT_CANNED_REPLIES_CRUD", "ORDERS_READ"))
        );
    }
}
