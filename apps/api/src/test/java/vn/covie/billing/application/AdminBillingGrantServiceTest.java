package vn.covie.billing.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Duration;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.audit.AuditLogWriter;
import vn.covie.shared.outbox.OutboxEventWriter;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.security.SystemRole;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

class AdminBillingGrantServiceTest {
    private static final Instant NOW = Instant.parse("2026-10-21T12:00:00Z");
    private final UUID adminUserId = UUID.fromString("d0ebf9ca-aa5a-5c32-9f6a-a81d7279f0b3");
    private final CurrentActor adminActor = new CurrentActor(adminUserId, Set.of(SystemRole.ADMIN), UUID.randomUUID());

    private JdbcTemplate jdbc;
    private AdminAccessPolicy admins;
    private AuditLogWriter audit;
    private RequestIdAccessor requests;
    private OutboxEventWriter outbox;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        admins = mock(AdminAccessPolicy.class);
        audit = mock(AuditLogWriter.class);
        requests = mock(RequestIdAccessor.class);
        outbox = mock(OutboxEventWriter.class);

        when(admins.requireAdmin()).thenReturn(adminActor);
        when(requests.current()).thenReturn("req-grant-test");
    }

    @Test
    void operatorApprovalIsRequiredBeforeAwardingFreeAccess() {
        var service = new AdminBillingGrantService(jdbc, admins, () -> NOW, audit, requests, outbox, false);
        assertThrows(RuntimeException.class, () -> service.grant(UUID.randomUUID(),
            new AdminBillingGrantService.Request(NOW.plus(Duration.ofDays(90)), "Test")));
        verifyNoInteractions(jdbc);
    }

    @Test
    void successfulGrantCreatesGrantRecordAuditsAndOutbox() {
        var service = new AdminBillingGrantService(jdbc, admins, () -> NOW, audit, requests, outbox, true);
        UUID merchantId = UUID.randomUUID();
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(merchantId))).thenReturn(1);

        Instant validUntil = NOW.plus(Duration.ofDays(90));
        String reason = "CoVie local demo seller entitlement - 90 days approved";

        AdminBillingGrantService.Grant grant = service.grant(merchantId, new AdminBillingGrantService.Request(validUntil, reason));

        assertNotNull(grant);
        assertNotNull(grant.id());
        assertEquals(merchantId, grant.merchantId());
        assertEquals("ADMIN", grant.sourceType());
        assertEquals(NOW, grant.validFrom());
        assertEquals(validUntil, grant.validUntil());
        assertNull(grant.revokedAt());
        assertEquals(reason, grant.reason());

        verify(jdbc).update(contains("insert into billing_entitlement_grants"),
            eq(grant.id()), eq(merchantId), eq(grant.id()), any(), any(), eq(reason), eq(adminUserId), any());
        verify(audit).securityEvent(eq(adminUserId), eq("BILLING_ADMIN_GRANT_CREATED"),
            eq("BILLING_ENTITLEMENT_GRANT"), eq(grant.id()), eq("req-grant-test"), any());
        verify(outbox).append(any());
    }

    @Test
    void grantWithInvalidDateOrReasonIsRejected() {
        var service = new AdminBillingGrantService(jdbc, admins, () -> NOW, audit, requests, outbox, true);
        UUID merchantId = UUID.randomUUID();

        // Past expiry
        ApiException exPast = assertThrows(ApiException.class, () -> service.grant(merchantId,
            new AdminBillingGrantService.Request(NOW.minusSeconds(1), "Valid reason")));
        assertEquals(ErrorCode.VALIDATION_FAILED, exPast.code());

        // More than 366 days
        ApiException exLong = assertThrows(ApiException.class, () -> service.grant(merchantId,
            new AdminBillingGrantService.Request(NOW.plus(Duration.ofDays(367)), "Valid reason")));
        assertEquals(ErrorCode.VALIDATION_FAILED, exLong.code());

        // Blank reason
        ApiException exBlank = assertThrows(ApiException.class, () -> service.grant(merchantId,
            new AdminBillingGrantService.Request(NOW.plus(Duration.ofDays(90)), "   ")));
        assertEquals(ErrorCode.VALIDATION_FAILED, exBlank.code());

        // Reason > 400 chars
        ApiException exTooLong = assertThrows(ApiException.class, () -> service.grant(merchantId,
            new AdminBillingGrantService.Request(NOW.plus(Duration.ofDays(90)), "a".repeat(401))));
        assertEquals(ErrorCode.VALIDATION_FAILED, exTooLong.code());
    }

    @Test
    void grantForNonExistentMerchantThrowsNotFound() {
        var service = new AdminBillingGrantService(jdbc, admins, () -> NOW, audit, requests, outbox, true);
        UUID merchantId = UUID.randomUUID();
        when(jdbc.queryForObject(anyString(), eq(Integer.class), eq(merchantId))).thenReturn(0);

        ApiException ex = assertThrows(ApiException.class, () -> service.grant(merchantId,
            new AdminBillingGrantService.Request(NOW.plus(Duration.ofDays(90)), "Valid reason")));
        assertEquals(ErrorCode.RESOURCE_NOT_FOUND, ex.code());
    }

    @Test
    void revokingActiveAdminGrantUpdatesRevokedAtAndAudits() {
        var service = new AdminBillingGrantService(jdbc, admins, () -> NOW, audit, requests, outbox, true);
        UUID grantId = UUID.randomUUID();
        when(jdbc.update(contains("update billing_entitlement_grants set revoked_at=?"), any(), eq(grantId))).thenReturn(1);

        assertDoesNotThrow(() -> service.revoke(grantId, "Operator revocation test"));

        verify(audit).securityEvent(eq(adminUserId), eq("BILLING_ADMIN_GRANT_REVOKED"),
            eq("BILLING_ENTITLEMENT_GRANT"), eq(grantId), eq("req-grant-test"), any());
    }

    @Test
    void revokingNonActiveOrNonAdminGrantThrowsConflict() {
        var service = new AdminBillingGrantService(jdbc, admins, () -> NOW, audit, requests, outbox, true);
        UUID grantId = UUID.randomUUID();
        when(jdbc.update(contains("update billing_entitlement_grants set revoked_at=?"), any(), eq(grantId))).thenReturn(0);

        ApiException ex = assertThrows(ApiException.class, () -> service.revoke(grantId, "Test revoke"));
        assertEquals(ErrorCode.BILLING_PAYMENT_UNAVAILABLE, ex.code());
    }
}
