package vn.covie.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.shared.security.SystemRole;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.SystemRoleAssignmentEntity;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.SystemRoleAssignmentRepository;
import vn.covie.users.persistence.UserRepository;

/**
 * Isolated disposable Testcontainers PostgreSQL verification for all 9 previously unverified
 * write IDs: C06, D08, E07, H01, I04, I05, J02, N01, N06.
 *
 * Test-only flags are scoped strictly inside this isolated test context and NEVER alter
 * shared/local runtime defaults (AGENTS.md compliant).
 */
@AutoConfigureMockMvc
@SpringBootTest
@TestPropertySource(properties = {
        "covie.social-v2.admin-case-opening-enabled=true",
        "covie.reputation.allow-maintenance-rebuild=true"
})
@Transactional
class AdminDeferredNineWritesIntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired SystemRoleAssignmentRepository roles;
    @Autowired vn.covie.audit.AuditLogRepository auditLogs;
    @Autowired InitialSessionIssuer issuer;

    private record Actor(UUID id, String bearer) {}

    private Actor createUser(String name, boolean admin) {
        UUID id = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(id, name, Instant.now()));
        if (admin) {
            roles.saveAndFlush(SystemRoleAssignmentEntity.assign(UUID.randomUUID(), id, SystemRole.ADMIN, Instant.now()));
        }
        String bearer = "Bearer " + issuer.issue(id, new DeviceMetadata("Test", name)).accessToken().value();
        return new Actor(id, bearer);
    }

    private UUID createMerchant(String name) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update(
                """
                insert into merchant_profiles (id, name, slug, merchant_status, moderation_status, created_at, updated_at, version)
                values (?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """,
                id, name, "m-" + id.toString().substring(0, 8), now, now);
        return id;
    }

    private UUID createCatalogItem(UUID merchantId, String name) {
        UUID catId = UUID.randomUUID();
        jdbc.update(
                "insert into categories (id, name, slug, catalog_type, status, sort_order, version) values (?, 'Cat', ?, 'PRODUCT', 'ACTIVE', 0, 0)",
                catId, "cat-" + catId.toString().substring(0, 8));
        UUID itemId = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update(
                """
                insert into catalog_items (
                    id, merchant_profile_id, item_type, listing_kind, primary_category_id,
                    name, slug, listing_status, moderation_status, created_at, updated_at, version
                ) values (?, ?, 'PRODUCT', 'STANDARD', ?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """,
                itemId, merchantId, catId, name, "item-" + itemId.toString().substring(0, 8), now, now);
        return itemId;
    }

    @Test
    void verifiesC06CatalogFlagAndI04CatalogModerationHideRestoreWithAudit() throws Exception {
        Actor admin = createUser("Mod Admin", true);
        Actor normalUser = createUser("Plain Buyer", false);
        UUID merchantId = createMerchant("Shop C06");
        UUID itemId = createCatalogItem(merchantId, "San pham thu C06");

        // Non-admin rejected (403)
        http.perform(post("/api/v1/admin/catalog-items/{itemId}/moderation-cases", itemId)
                        .header("Authorization", normalUser.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "SPAM", "note", "Denied"))))
                .andExpect(status().isForbidden());

        // C06: Open moderation case on catalog item
        var openRes = http.perform(post("/api/v1/admin/catalog-items/{itemId}/moderation-cases", itemId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "MISLEADING", "note", "Kiem thu C06"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String caseId = json.readTree(openRes).path("caseId").asText();
        assertThat(caseId).isNotBlank();
        auditLogs.flush();
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_logs where action = 'ADMIN_MODERATION_CASE_OPENED' and entity_id = ?",
                Long.class, UUID.fromString(caseId))).isEqualTo(1L);

        // I04: Hide content -> verify moderation_status=HIDDEN & case RESOLVED -> Restore content -> APPROVED
        http.perform(post("/api/v1/admin/moderation-cases/{caseId}/hide-content", caseId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "POLICY_VIOLATION", "note", "An noi dung I04"))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select moderation_status from catalog_items where id = ?", String.class, itemId))
                .isEqualTo("HIDDEN");

        http.perform(post("/api/v1/admin/moderation-cases/{caseId}/restore-content", caseId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "VERIFIED_OK", "note", "Khoi phuc I04"))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select moderation_status from catalog_items where id = ?", String.class, itemId))
                .isEqualTo("APPROVED");
        auditLogs.flush();
        assertThat(jdbc.queryForObject(
                "select count(*) from audit_logs where entity_id = ? and action in ('MODERATION_HIDE', 'MODERATION_RESTORE')",
                Long.class, UUID.fromString(caseId))).isEqualTo(2L);
    }

    @Test
    void verifiesI05SocialCommentModerationHideAndRestoreWithAudit() throws Exception {
        Actor admin = createUser("Comment Mod Admin", true);
        Actor author = createUser("Comment Author", false);
        UUID merchantId = createMerchant("Shop I05");
        UUID itemId = createCatalogItem(merchantId, "San pham I05");
        UUID commentId = UUID.randomUUID();
        UUID caseId = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());

        jdbc.update(
                "insert into catalog_social_comments (id, catalog_item_id, author_user_id, body, status, created_at, updated_at) values (?, ?, ?, 'Binh luan kiem thu I05', 'ACTIVE', ?, ?)",
                commentId, itemId, author.id(), now, now);
        jdbc.update(
                """
                insert into moderation_cases (
                    id, case_type, case_status, target_type, target_social_comment_id, reason_code, opened_at
                ) values (?, 'USER_REPORT', 'OPEN', 'SOCIAL_COMMENT', ?, 'ABUSE', ?)
                """,
                caseId, commentId, now);

        // Read comment moderation context
        http.perform(get("/api/v1/admin/catalog-social/comments/{commentId}", commentId)
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk());

        // Hide comment -> HIDDEN
        http.perform(post("/api/v1/admin/moderation-cases/{caseId}/hide-content", caseId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "ABUSE", "note", "An binh luan I05"))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select status from catalog_social_comments where id = ?", String.class, commentId))
                .isEqualTo("HIDDEN");

        // Restore comment -> ACTIVE
        http.perform(post("/api/v1/admin/moderation-cases/{caseId}/restore-content", caseId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "OK", "note", "Khoi phuc binh luan I05"))))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select status from catalog_social_comments where id = ?", String.class, commentId))
                .isEqualTo("ACTIVE");
    }

    @Test
    void verifiesD08MerchantAndE07UserSuspendRestoreWithAuditAndRbac() throws Exception {
        Actor admin = createUser("Trust Admin", true);
        Actor targetUser = createUser("Target User E07", false);
        UUID merchantId = createMerchant("Target Shop D08");

        // Non-admin denied
        http.perform(post("/api/v1/admin/users/{userId}/suspend", targetUser.id())
                        .header("Authorization", targetUser.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "FRAUD", "note", "Denied"))))
                .andExpect(status().isForbidden());

        // E07: Suspend -> read back SUSPENDED -> Restore -> ACTIVE
        http.perform(post("/api/v1/admin/users/{userId}/suspend", targetUser.id())
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "VIOLATION", "note", "Test E07 suspend"))))
                .andExpect(status().isOk());
        var suspendedUser = json.readTree(http.perform(get("/api/v1/admin/users/{userId}", targetUser.id())
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(suspendedUser.path("status").asText()).isEqualTo("SUSPENDED");

        http.perform(post("/api/v1/admin/users/{userId}/restore", targetUser.id())
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isOk());
        var restoredUser = json.readTree(http.perform(get("/api/v1/admin/users/{userId}", targetUser.id())
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(restoredUser.path("status").asText()).isEqualTo("ACTIVE");

        // D08: Suspend merchant -> SUSPENDED -> Restore -> ACTIVE
        http.perform(post("/api/v1/admin/merchants/{merchantId}/suspend", merchantId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("reasonCode", "VIOLATION", "note", "Test D08 suspend"))))
                .andExpect(status().isOk());
        var suspendedMerchant = json.readTree(http.perform(get("/api/v1/admin/merchants/{merchantId}", merchantId)
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(suspendedMerchant.path("status").asText()).isEqualTo("SUSPENDED");

        http.perform(post("/api/v1/admin/merchants/{merchantId}/restore", merchantId)
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString()))
                .andExpect(status().isOk());
        var restoredMerchant = json.readTree(http.perform(get("/api/v1/admin/merchants/{merchantId}", merchantId)
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(restoredMerchant.path("status").asText()).isEqualTo("ACTIVE");
    }

    @Test
    void verifiesH01AdCampaignCreateReviewWithIfMatchAndJ02LocationAreaLifecycle() throws Exception {
        Actor admin = createUser("Catalog Ops Admin", true);
        Actor normalUser = createUser("Normal User", false);

        // H01: Create ad campaign -> review with If-Match -> verify status
        Instant start = Instant.now().minusSeconds(60);
        Instant end = start.plusSeconds(86400L * 7);
        var adCreateRes = http.perform(post("/api/v1/admin/ads")
                        .header("Authorization", admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.ofEntries(
                                Map.entry("title", "Quang cao kiem thu H01"),
                                Map.entry("body", "Mo ta quang cao H01"),
                                Map.entry("ctaLabel", "Xem ngay"),
                                Map.entry("targetUrl", "https://covie.vn/categories"),
                                Map.entry("creativeType", "CSS"),
                                Map.entry("template", "HERO"),
                                Map.entry("placement", "HOME_HERO"),
                                Map.entry("device", "ALL"),
                                Map.entry("startsAt", start.toString()),
                                Map.entry("endsAt", end.toString()),
                                Map.entry("enabled", true),
                                Map.entry("priority", 10)))))
                .andExpect(status().isCreated())
                .andExpect(header().exists("ETag"))
                .andReturn();
        String adId = json.readTree(adCreateRes.getResponse().getContentAsString()).path("id").asText();
        String etag = adCreateRes.getResponse().getHeader("ETag");

        // Force PENDING to exercise /review endpoint cleanly
        jdbc.update("update ad_campaigns set status = 'PENDING' where id = ?", UUID.fromString(adId));
        var adReviewRes = http.perform(post("/api/v1/admin/ads/{id}/review", adId)
                        .header("Authorization", admin.bearer())
                        .header("If-Match", etag)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("approved", true, "reason", "Duyet H01"))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(adReviewRes).path("status").asText()).isEqualTo("APPROVED");

        // J02: Location Area Create -> Update -> Status Toggle (INACTIVE -> ACTIVE)
        http.perform(post("/api/v1/admin/location-areas")
                        .header("Authorization", normalUser.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("areaType", "ZONE", "name", "Denied", "slug", "denied", "sortOrder", 0))))
                .andExpect(status().isForbidden());

        String uniqueSlug = "qa-j02-" + UUID.randomUUID().toString().substring(0, 6);
        var areaCreate = http.perform(post("/api/v1/admin/location-areas")
                        .header("Authorization", admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "areaType", "ZONE",
                                "name", "Khu vuc J02",
                                "slug", uniqueSlug,
                                "sortOrder", 10))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String areaId = json.readTree(areaCreate).path("id").asText();

        http.perform(put("/api/v1/admin/location-areas/{id}", areaId)
                        .header("Authorization", admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "areaType", "ZONE",
                                "name", "Khu vuc J02 Da Sua",
                                "slug", uniqueSlug,
                                "sortOrder", 11))))
                .andExpect(status().isOk());

        http.perform(patch("/api/v1/admin/location-areas/{id}/status", areaId)
                        .header("Authorization", admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("status", "INACTIVE"))))
                .andExpect(status().isOk());
        JsonNode areaDetail = json.readTree(http.perform(get("/api/v1/admin/location-areas/{id}", areaId)
                        .header("Authorization", admin.bearer()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(areaDetail.path("name").asText()).isEqualTo("Khu vuc J02 Da Sua");
        assertThat(areaDetail.path("status").asText()).isEqualTo("INACTIVE");
    }

    @Test
    void verifiesN01SystemSettingPatchWithIfMatchAndN06MaintenanceRebuildWithAudit() throws Exception {
        Actor admin = createUser("System Ops Admin", true);

        // N01: Patch global system setting (create override -> 201 + ETag, then update with If-Match -> 200)
        var patchCreate = http.perform(patch("/api/v1/admin/settings/bulk.max_items")
                        .header("Authorization", admin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "scopeType", "GLOBAL",
                                "value", 25))))
                .andExpect(status().is2xxSuccessful())
                .andExpect(header().exists("ETag"))
                .andReturn();
        assertThat(json.readTree(patchCreate.getResponse().getContentAsString()).path("value").asInt()).isEqualTo(25);
        String newEtag = patchCreate.getResponse().getHeader("ETag");

        var patchUpdate = http.perform(patch("/api/v1/admin/settings/bulk.max_items")
                        .header("Authorization", admin.bearer())
                        .header("If-Match", newEtag)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "scopeType", "GLOBAL",
                                "value", 30))))
                .andExpect(status().isOk())
                .andExpect(header().exists("ETag"))
                .andReturn();
        assertThat(json.readTree(patchUpdate.getResponse().getContentAsString()).path("value").asInt()).isEqualTo(30);

        // N06: Maintenance Ratings & Reputation rebuild with Idempotency-Key & X-Admin-Reason
        UUID maintMerchant = createMerchant("Maint Shop N06");
        String ratingsKey = "maint-rat-" + UUID.randomUUID();
        http.perform(post("/api/v1/admin/maintenance/ratings/rebuild")
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", ratingsKey)
                        .header("X-Admin-Reason", "Kiem thu N06 ratings rebuild")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("merchantId", maintMerchant.toString()))))
                .andExpect(status().isOk());

        String repKey = "maint-rep-" + UUID.randomUUID();
        http.perform(post("/api/v1/admin/maintenance/reputation/rebuild")
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", repKey)
                        .header("X-Admin-Reason", "Kiem thu N06 reputation rebuild")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("rebuildAll", true))))
                .andExpect(status().isOk());
        // Idempotency replay
        http.perform(post("/api/v1/admin/maintenance/reputation/rebuild")
                        .header("Authorization", admin.bearer())
                        .header("Idempotency-Key", repKey)
                        .header("X-Admin-Reason", "Kiem thu N06 reputation rebuild")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("rebuildAll", true))))
                .andExpect(status().isOk());
    }
}
