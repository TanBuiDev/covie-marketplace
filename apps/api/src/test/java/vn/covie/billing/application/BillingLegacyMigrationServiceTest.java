package vn.covie.billing.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.audit.AuditLogWriter;
import vn.covie.settings.application.SystemSettingContext;
import vn.covie.settings.application.SystemSettingResolver;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.security.SystemRole;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.RequestIdAccessor;

class BillingLegacyMigrationServiceTest {
    private static final Instant NOW = Instant.parse("2026-10-16T00:00:00Z");
    private final CurrentActor adminActor = new CurrentActor(UUID.randomUUID(), Set.of(SystemRole.ADMIN), UUID.randomUUID());

    @Test void cutoffCannotTargetFutureMerchants() {
        assertThrows(RuntimeException.class,
            () -> BillingLegacyMigrationService.validateCutoff(NOW.plusSeconds(1), NOW));
    }

    @Test void cutoffMustBeExplicit() {
        assertThrows(RuntimeException.class,
            () -> BillingLegacyMigrationService.validateCutoff(null, NOW));
    }

    @Test void legacyMigrationRequiresOperationsApproval() {
        AdminAccessPolicy admins = mock(AdminAccessPolicy.class);
        when(admins.requireAdmin()).thenReturn(adminActor);
        SystemSettingResolver settings = mock(SystemSettingResolver.class);

        var service = new BillingLegacyMigrationService(mock(JdbcTemplate.class), admins,
            settings, () -> NOW, mock(AuditLogWriter.class), mock(RequestIdAccessor.class), false);

        var request = new BillingLegacyMigrationService.GrantRequest(NOW.minusSeconds(1), NOW.plusSeconds(90 * 86400), "Migration");
        ApiException ex = assertThrows(ApiException.class, () -> service.grant(request));
        assertTrue(ex.getMessage().contains("Legacy billing grants require an explicit operations approval"));
    }

    @Test void legacyMigrationRequiresEnforcementToBeOff() {
        AdminAccessPolicy admins = mock(AdminAccessPolicy.class);
        when(admins.requireAdmin()).thenReturn(adminActor);
        SystemSettingResolver settings = mock(SystemSettingResolver.class);
        when(settings.bool(eq("billing.enforcement_enabled"), any(SystemSettingContext.class))).thenReturn(true);

        var service = new BillingLegacyMigrationService(mock(JdbcTemplate.class), admins,
            settings, () -> NOW, mock(AuditLogWriter.class), mock(RequestIdAccessor.class), true);

        var request = new BillingLegacyMigrationService.GrantRequest(NOW.minusSeconds(1), NOW.plusSeconds(90 * 86400), "Migration");
        ApiException ex = assertThrows(ApiException.class, () -> service.grant(request));
        assertTrue(ex.getMessage().contains("Turn enforcement off before migrating existing shops"));
    }
}
