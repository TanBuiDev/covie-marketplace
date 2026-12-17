package vn.covie.admin.security;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.security.SystemRole;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/**
 * Enforces fixed 4-group Admin RBAC (POL-05) while preserving backward compatibility
 * for legacy global ADMIN accounts that have no explicit rows in admin_group_assignments.
 */
@Service
public final class AdminAccessPolicy {
    private final CurrentActorProvider actors;
    private final JdbcTemplate jdbc;

    public AdminAccessPolicy(CurrentActorProvider actors) {
        this(actors, null);
    }

    @Autowired
    public AdminAccessPolicy(CurrentActorProvider actors, JdbcTemplate jdbc) {
        this.actors = actors;
        this.jdbc = jdbc;
    }

    public CurrentActor currentActor() {
        return actors.currentActor();
    }

    public Set<AdminGroup> effectiveGroups(CurrentActor actor) {
        if (actor == null) {
            return Set.of();
        }
        List<String> assigned = queryAssignedGroupCodes(actor.userId());
        if (!assigned.isEmpty()) {
            EnumSet<AdminGroup> groups = EnumSet.noneOf(AdminGroup.class);
            for (String code : assigned) {
                try {
                    groups.add(AdminGroup.valueOf(code));
                } catch (IllegalArgumentException ignored) {
                    // ignore unknown code
                }
            }
            return Set.copyOf(groups);
        }
        // Backward compatibility: global ADMIN with no explicit scoped assignment has full SYSTEM_ADMIN privileges.
        if (actor.globalRoles().contains(SystemRole.ADMIN)) {
            return Set.copyOf(EnumSet.allOf(AdminGroup.class));
        }
        return Set.of();
    }

    public Set<AdminGroup> effectiveGroupsForCurrentActor() {
        return effectiveGroups(actors.currentActor());
    }

    public boolean isSystemAdmin(CurrentActor actor) {
        return effectiveGroups(actor).contains(AdminGroup.SYSTEM_ADMIN);
    }

    /**
     * Requires SYSTEM_ADMIN privileges (preserving legacy global ADMIN behavior).
     */
    public CurrentActor requireAdmin() {
        CurrentActor actor = actors.currentActor();
        if (!isSystemAdmin(actor)) {
            throw new ApiException(
                    ErrorCode.ADMIN_ROLE_REQUIRED,
                    HttpStatus.FORBIDDEN,
                    "Administrator role is required.");
        }
        return actor;
    }

    /**
     * Requires SYSTEM_ADMIN or at least one of the specified fixed Admin groups.
     */
    public CurrentActor requireAnyGroup(AdminGroup... allowed) {
        CurrentActor actor = actors.currentActor();
        Set<AdminGroup> groups = effectiveGroups(actor);
        if (groups.contains(AdminGroup.SYSTEM_ADMIN)) {
            return actor;
        }
        if (allowed != null && Arrays.stream(allowed).anyMatch(groups::contains)) {
            return actor;
        }
        throw new ApiException(
                ErrorCode.ADMIN_ROLE_REQUIRED,
                HttpStatus.FORBIDDEN,
                "Required administrative permission group is missing.");
    }

    /**
     * Requires membership in any fixed Admin group (used for shared read-only operational views).
     */
    public CurrentActor requireAnyAdminGroup() {
        CurrentActor actor = actors.currentActor();
        if (effectiveGroups(actor).isEmpty()) {
            throw new ApiException(
                    ErrorCode.ADMIN_ROLE_REQUIRED,
                    HttpStatus.FORBIDDEN,
                    "Administrator role is required.");
        }
        return actor;
    }

    private List<String> queryAssignedGroupCodes(UUID userId) {
        if (jdbc == null || userId == null) {
            return List.of();
        }
        return jdbc.queryForList(
                "select group_code from admin_group_assignments where user_id = ? order by group_code",
                String.class,
                userId);
    }
}
