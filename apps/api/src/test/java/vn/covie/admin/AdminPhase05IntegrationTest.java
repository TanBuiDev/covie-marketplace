package vn.covie.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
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

@AutoConfigureMockMvc
@SpringBootTest
@Transactional
class AdminPhase05IntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired SystemRoleAssignmentRepository roles;
    @Autowired vn.covie.audit.AuditLogRepository auditLogs;
    @Autowired InitialSessionIssuer issuer;

    private record Actor(UUID id, String bearer) {}

    private Actor createUser(String name, boolean globalAdmin) {
        UUID id = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(id, name, Instant.now()));
        if (globalAdmin) {
            roles.saveAndFlush(SystemRoleAssignmentEntity.assign(UUID.randomUUID(), id, SystemRole.ADMIN, Instant.now()));
        }
        String token = "Bearer " + issuer.issue(id, new DeviceMetadata("Test", name)).accessToken().value();
        return new Actor(id, token);
    }

    private UUID createArea(String name, String slug) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update(
                """
                insert into location_areas (id, area_type, name, slug, status, sort_order, created_at, updated_at, version)
                values (?, 'DISTRICT', ?, ?, 'ACTIVE', 0, ?, ?, 0)
                """,
                id, name, slug + "-" + id.toString().substring(0, 6), now, now);
        return id;
    }

    private UUID createCategory(String name, String slug, String catalogType) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                """
                insert into categories (id, name, slug, catalog_type, status, sort_order, version)
                values (?, ?, ?, ?, 'ACTIVE', 0, 0)
                """,
                id, name, slug + "-" + id.toString().substring(0, 6), catalogType);
        return id;
    }

    private record MerchantSeed(UUID merchantId, UUID locationId) {}

    private MerchantSeed createMerchantWithOwner(UUID ownerUserId, String name, UUID areaId) {
        UUID merchantId = UUID.randomUUID();
        UUID locId = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update(
                """
                insert into merchant_profiles (id, name, slug, merchant_status, moderation_status, created_at, updated_at, version)
                values (?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """,
                merchantId, name, "shop-" + merchantId.toString().substring(0, 8), now, now);
        jdbc.update(
                """
                insert into merchant_memberships (id, merchant_profile_id, user_id, role, membership_status, joined_at, created_at, version)
                values (?, ?, ?, 'OWNER', 'ACTIVE', ?, ?, 0)
                """,
                UUID.randomUUID(), merchantId, ownerUserId, now, now);
        jdbc.update(
                """
                insert into merchant_locations (
                    id, merchant_profile_id, name, address_text, location_area_id,
                    geo_point, pin_source, timezone, location_status,
                    pickup_enabled, seller_delivery_enabled, service_enabled, currency_code, created_at, updated_at, version
                ) values (?, ?, ?, '123 Duong Thu Nghiem', ?,
                    ST_GeogFromText('SRID=4326;POINT(106.7009 10.7769)'), 'GPS', 'Asia/Ho_Chi_Minh', 'ACTIVE',
                    true, true, true, 'VND', ?, ?, 0)
                """,
                locId, merchantId, name + " CN1", areaId, now, now);
        return new MerchantSeed(merchantId, locId);
    }

    private UUID createCatalogItem(UUID merchantId, UUID categoryId, String itemType, String listingKind, String name) {
        UUID itemId = UUID.randomUUID();
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update(
                """
                insert into catalog_items (
                    id, merchant_profile_id, item_type, listing_kind, primary_category_id,
                    name, slug, listing_status, moderation_status, created_at, updated_at, version
                ) values (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """,
                itemId, merchantId, itemType, listingKind, categoryId,
                name, "item-" + itemId.toString().substring(0, 8), now, now);
        return itemId;
    }

    private UUID createOrder(
            UUID buyerId,
            MerchantSeed merchant,
            UUID catalogItemId,
            String orderType,
            String status,
            String shippingFeeType,
            Long shippingFee,
            long subtotal,
            Instant createdAt,
            Instant anchorAt,
            String anchorEventType) {
        UUID orderId = UUID.randomUUID();
        String code = "CV-T-" + orderId.toString().substring(0, 6).toUpperCase();
        Long total = "NEGOTIATED".equals(shippingFeeType) ? null : (shippingFee == null ? subtotal : subtotal + shippingFee);
        long knownTotal = "NEGOTIATED".equals(shippingFeeType) ? subtotal : (total == null ? subtotal : total);
        Timestamp createdTs = Timestamp.from(createdAt);
        Timestamp completedTs = "COMPLETED".equals(status) && anchorAt != null ? Timestamp.from(anchorAt) : null;

        jdbc.update(
                """
                insert into orders (
                    id, order_code, order_type, buyer_user_id, merchant_profile_id, merchant_location_id,
                    status, source_type, payment_method, subtotal, shipping_fee_type, shipping_fee,
                    known_total, total_amount, currency_code, completed_at, created_at, updated_at, version
                ) values (?, ?, ?, ?, ?, ?, ?, 'MARKETPLACE', 'COD', ?, ?, ?, ?, ?, 'VND', ?, ?, ?, 0)
                """,
                orderId, code, orderType, buyerId, merchant.merchantId(), merchant.locationId(),
                status, subtotal, shippingFeeType, shippingFee, knownTotal, total, completedTs, createdTs, createdTs);

        jdbc.update(
                """
                insert into order_items (
                    id, order_id, catalog_item_id, item_type, quantity, unit_price, line_total, currency_code, item_snapshot, created_at
                ) values (?, ?, ?, ?, 1, ?, ?, 'VND', '{}'::jsonb, ?)
                """,
                UUID.randomUUID(), orderId, catalogItemId, orderType, subtotal, subtotal, createdTs);

        if ("SERVICE".equals(orderType)) {
            jdbc.update(
                    """
                    insert into service_fulfillments (
                        order_id, service_address_snapshot, provider_location_snapshot,
                        buyer_contact_snapshot, merchant_contact_snapshot, provider_marked_performed_at, created_at
                    ) values (?, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, ?, ?)
                    """,
                    orderId, anchorAt == null ? null : Timestamp.from(anchorAt), createdTs);
        }

        if (anchorAt != null && anchorEventType != null) {
            jdbc.update(
                    """
                    insert into order_events (id, order_id, event_type, actor_context, created_at)
                    values (?, ?, ?, 'BUYER', ?)
                    """,
                    UUID.randomUUID(), orderId, anchorEventType, Timestamp.from(anchorAt));
        }

        return orderId;
    }

    @Test
    void chatProtectsParticipantsProposalsAndReportedHistory() throws Exception {
        var buyer = createUser("Buyer", false);
        var seller = createUser("Seller", false);
        var other = createUser("Other", false);
        var admin = createUser("Moderator", true);
        var shop = createMerchantWithOwner(seller.id(), "Shop", createArea("Chat", "chat"));
        String root = "/api/v1/chat/rooms";
        var opened = http.perform(post(root).header("Authorization", buyer.bearer())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("topic","STORE","subjectId",shop.merchantId()))))
                .andExpect(status().isOk()).andReturn();
        String room = root + "/" + json.readTree(opened.getResponse().getContentAsString()).get("id").asText();
        String messages = room + "/messages";
        String body = json.writeValueAsString(Map.of("requestId",UUID.randomUUID(),"kind","FEE","content","12000"));
        for (int i=0; i<2; i++) {
            http.perform(post(messages).header("Authorization", buyer.bearer())
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        }
        http.perform(get(messages).header("Authorization",other.bearer())).andExpect(status().isNotFound());
        var inbox = http.perform(get(root).param("merchantId",shop.merchantId().toString())
                .header("Authorization",seller.bearer())).andExpect(status().isOk()).andReturn();
        assertThat(json.readTree(inbox.getResponse().getContentAsString()).get(0).get("unread").asInt()).isOne();
        var history = http.perform(get(messages).header("Authorization",seller.bearer())).andReturn();
        long seq = json.readTree(history.getResponse().getContentAsString()).get(0).get("seq").asLong();
        String accept = json.writeValueAsString(Map.of("requestId",UUID.randomUUID(),"kind","ACCEPT","proposal",seq));
        http.perform(post(messages).header("Authorization",buyer.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content(accept)).andExpect(status().isConflict());
        http.perform(post(messages).header("Authorization",seller.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content(accept)).andExpect(status().isOk());
        http.perform(post(room+"/reports").header("Authorization",buyer.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"spam\"}")).andExpect(status().isOk());
        String reports = "/api/v1/chat/reports";
        http.perform(get(reports).header("Authorization",seller.bearer())).andExpect(status().isForbidden());
        var result = http.perform(get(reports).header("Authorization",admin.bearer())).andReturn();
        var report = json.readTree(result.getResponse().getContentAsString()).get(0);
        http.perform(put(reports+"/"+report.get("id").asText()).header("Authorization",admin.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"decision\":\"FREEZE\",\"rationale\":\"spam\"}"))
                .andExpect(status().isOk());
        http.perform(post(messages).header("Authorization",seller.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content(body)).andExpect(status().isConflict());
    }

    @Test
    void fullCrossRoleComplaintLifecycleWithIsolationIdempotencyAndSeparateRefundFacts() throws Exception {
        Actor sysAdmin = createUser("Sys Admin", true);
        Actor supportStaff = createUser("CSKH Staff", false);
        Actor buyerA = createUser("Buyer A", false);
        Actor buyerB = createUser("Buyer B", false);
        Actor sellerA = createUser("Seller A", false);
        Actor sellerB = createUser("Seller B", false);

        // Assign SUPPORT group to supportStaff
        http.perform(put("/api/v1/admin/access/groups/{userId}", supportStaff.id())
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("groups", List.of("SUPPORT"), "reason", "Assign CSKH"))))
                .andExpect(status().isOk());

        UUID area = createArea("Quan 1", "quan-1");
        MerchantSeed shopA = createMerchantWithOwner(sellerA.id(), "Shop A", area);
        MerchantSeed shopB = createMerchantWithOwner(sellerB.id(), "Shop B", area);
        UUID groceryCat = createCategory("Tap hoa", "tap-hoa-gia-dung", "PRODUCT");
        UUID itemA = createCatalogItem(shopA.merchantId(), groceryCat, "PRODUCT", "STANDARD", "Noi com dien");

        Instant receivedAt = Instant.now().minus(Duration.ofHours(4));
        UUID orderId = createOrder(
                buyerA.id(), shopA, itemA, "PRODUCT", "COMPLETED", "FIXED", 15000L, 120000L,
                receivedAt.minus(Duration.ofHours(2)), receivedAt, "BUYER_CONFIRMED_RECEIVED");

        // 1. Buyer A checks eligibility & opens complaint (with idempotency replay check)
        var openBody = json.writeValueAsString(Map.of(
                "orderId", orderId.toString(),
                "category", "QUALITY_DEFECT",
                "subject", "San pham bi tray xuoc nap",
                "description", "Nhan hang kiem tra thay nap bi tray xuoc va mop nhe.",
                "requestedRemedy", "DIRECT_REFUND"));

        String openKey = "open-" + UUID.randomUUID();
        var openRes1 = http.perform(post("/api/v1/me/support-cases")
                        .header("Authorization", buyerA.bearer())
                        .header("Idempotency-Key", openKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(openBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String caseId = json.readTree(openRes1).path("supportCase").path("id").asText();
        assertThat(json.readTree(openRes1).path("supportCase").path("policyGroup").asText()).isEqualTo("GROCERY_HOME");
        assertThat(json.readTree(openRes1).path("supportCase").path("windowStatus").asText()).isEqualTo("WITHIN_WINDOW");

        // Repeat with same Idempotency-Key -> same caseId, zero duplicate cases/events
        var openRes2 = http.perform(post("/api/v1/me/support-cases")
                        .header("Authorization", buyerA.bearer())
                        .header("Idempotency-Key", openKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(openBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(openRes2).path("supportCase").path("id").asText()).isEqualTo(caseId);
        assertThat(jdbc.queryForObject("select count(*) from support_cases where order_id = ?", Long.class, orderId)).isEqualTo(1L);

        // 2. Cross-tenant isolation: Buyer B and Seller B cannot read or mutate
        http.perform(get("/api/v1/me/support-cases/{caseId}", caseId).header("Authorization", buyerB.bearer()))
                .andExpect(status().isNotFound());
        http.perform(post("/api/v1/me/support-cases/{caseId}/messages", caseId)
                        .header("Authorization", buyerB.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("body", "Unauthorized buyer reply"))))
                .andExpect(status().isNotFound());
        http.perform(get("/api/v1/merchants/{mId}/support-cases/{caseId}", shopB.merchantId(), caseId)
                        .header("Authorization", sellerB.bearer()))
                .andExpect(status().isNotFound());
        http.perform(post("/api/v1/merchants/{mId}/support-cases/{caseId}/respond", shopB.merchantId(), caseId)
                        .header("Authorization", sellerB.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("body", "Unauthorized seller response"))))
                .andExpect(status().isNotFound());

        // 3. Owning Seller A sees & responds (with idempotency check)
        String sellerKey = "seller-" + UUID.randomUUID();
        String sellerBody = json.writeValueAsString(Map.of(
                "body", "Cua hang dong y hoan truc tiep 120.000 d qua chuyen khoan.",
                "proposedRemedy", "DIRECT_REFUND"));
        http.perform(post("/api/v1/merchants/{mId}/support-cases/{caseId}/respond", shopA.merchantId(), caseId)
                        .header("Authorization", sellerA.bearer())
                        .header("Idempotency-Key", sellerKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(sellerBody))
                .andExpect(status().isOk());
        http.perform(post("/api/v1/merchants/{mId}/support-cases/{caseId}/respond", shopA.merchantId(), caseId)
                        .header("Authorization", sellerA.bearer())
                        .header("Idempotency-Key", sellerKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(sellerBody))
                .andExpect(status().isOk());

        // 4. CSKH (SUPPORT group) adds internal note, records refund agreement & refund confirmation separately, then resolves
        http.perform(post("/api/v1/admin/support-cases/{caseId}/messages", caseId)
                        .header("Authorization", supportStaff.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("body", "Ghi chu noi bo CSKH - khong hien cho buyer", "internalNote", true))))
                .andExpect(status().isOk());

        // Attempting refund-confirmation BEFORE refund-agreement must fail (409)
        http.perform(post("/api/v1/admin/support-cases/{caseId}/refund-confirmation", caseId)
                        .header("Authorization", supportStaff.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("basis", "Chua dong y"))))
                .andExpect(status().isConflict());

        // Record refund agreement ("Đã đồng ý hoàn")
        http.perform(post("/api/v1/admin/support-cases/{caseId}/refund-agreement", caseId)
                        .header("Authorization", supportStaff.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("amountVnd", 120000, "basis", "Hai ben thong nhat hoan 120.000 d truc tiep"))))
                .andExpect(status().isOk());

        // Record refund confirmation ("Đã xác nhận hoàn")
        http.perform(post("/api/v1/admin/support-cases/{caseId}/refund-confirmation", caseId)
                        .header("Authorization", supportStaff.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("basis", "Bien lai chuyen khoan truc tiep FT261217001"))))
                .andExpect(status().isOk());

        // Resolve case
        String resolveKey = "resolve-" + UUID.randomUUID();
        String resolveBody = json.writeValueAsString(Map.of(
                "resolutionType", "DIRECT_REFUND",
                "resolutionSummary", "Cua hang da hoan truc tiep 120.000 d va khach da xac nhan.",
                "closeCase", false));
        http.perform(post("/api/v1/admin/support-cases/{caseId}/resolve", caseId)
                        .header("Authorization", supportStaff.bearer())
                        .header("Idempotency-Key", resolveKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(resolveBody))
                .andExpect(status().isOk());
        // Replay resolve with same key -> zero duplicate resolution events
        http.perform(post("/api/v1/admin/support-cases/{caseId}/resolve", caseId)
                        .header("Authorization", supportStaff.bearer())
                        .header("Idempotency-Key", resolveKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(resolveBody))
                .andExpect(status().isOk());

        // 5. Buyer A reads back full case: sees resolution, separate refund agreement/confirmation facts, and NO internal note
        var buyerRead = http.perform(get("/api/v1/me/support-cases/{caseId}", caseId).header("Authorization", buyerA.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode detail = json.readTree(buyerRead);
        assertThat(detail.path("supportCase").path("status").asText()).isEqualTo("RESOLVED");
        assertThat(detail.path("supportCase").path("resolutionType").asText()).isEqualTo("DIRECT_REFUND");
        assertThat(detail.path("supportCase").path("refundAgreedAmountVnd").asLong()).isEqualTo(120000L);
        assertThat(detail.path("supportCase").path("refundAgreedAt").isTextual()).isTrue();
        assertThat(detail.path("supportCase").path("refundConfirmedAt").isTextual()).isTrue();
        assertThat(detail.path("supportCase").path("refundConfirmedBasis").asText()).contains("FT261217001");
        assertThat(buyerRead).doesNotContain("Ghi chu noi bo CSKH");

        // Verify audit logs recorded
        Long auditCount = jdbc.queryForObject(
                "select count(*) from audit_logs where entity_id = ? and action in ('SUPPORT_REFUND_AGREED', 'SUPPORT_REFUND_CONFIRMED', 'SUPPORT_CASE_RESOLVED')",
                Long.class, UUID.fromString(caseId));
        assertThat(auditCount).isEqualTo(3L);
    }

    @Test
    void enforcesExactPolicyWindowsOnBothSidesForAllFourGroupsAndHandlesMissingTimestampsManually() throws Exception {
        Actor buyer = createUser("Boundary Buyer", false);
        Actor seller = createUser("Boundary Seller", false);
        UUID area = createArea("Quan 3", "quan-3");
        MerchantSeed shop = createMerchantWithOwner(seller.id(), "Boundary Shop", area);

        UUID freshCat = createCategory("Am thuc tuoi", "am-thuc-tuoi", "PRODUCT");
        UUID groceryCat = createCategory("Gia dung", "gia-dung", "PRODUCT");
        UUID resaleCat = createCategory("Thanh ly", "do-cu-thanh-ly", "PRODUCT");
        UUID serviceCat = createCategory("Sua chua", "sua-chua-tai-nha", "SERVICE");

        UUID freshItem = createCatalogItem(shop.merchantId(), freshCat, "PRODUCT", "STANDARD", "Com tam");
        UUID groceryItem = createCatalogItem(shop.merchantId(), groceryCat, "PRODUCT", "STANDARD", "Binh giu nhiet");
        UUID resaleItem = createCatalogItem(shop.merchantId(), resaleCat, "PRODUCT", "RESALE", "Ban go cu");
        UUID serviceItem = createCatalogItem(shop.merchantId(), serviceCat, "SERVICE", "STANDARD", "Ve sinh may lanh");

        Instant now = Instant.now();

        // 1. FRESH_FOOD (2h): inside (1h58m) -> 201; outside (2h02m) -> 422
        UUID freshIn = createOrder(buyer.id(), shop, freshItem, "PRODUCT", "COMPLETED", "FIXED", 10000L, 50000L,
                now.minus(Duration.ofHours(3)), now.minus(Duration.ofMinutes(118)), "BUYER_CONFIRMED_RECEIVED");
        UUID freshOut = createOrder(buyer.id(), shop, freshItem, "PRODUCT", "COMPLETED", "FIXED", 10000L, 50000L,
                now.minus(Duration.ofHours(4)), now.minus(Duration.ofMinutes(122)), "BUYER_CONFIRMED_RECEIVED");
        assertOpenComplaint(buyer, freshIn, 201, "FRESH_FOOD", "WITHIN_WINDOW");
        assertOpenComplaint(buyer, freshOut, 422, null, null);

        // 2. GROCERY_HOME (7d = 168h): inside (167h58m) -> 201; outside (168h02m) -> 422
        UUID grocIn = createOrder(buyer.id(), shop, groceryItem, "PRODUCT", "COMPLETED", "FIXED", 15000L, 200000L,
                now.minus(Duration.ofDays(8)), now.minus(Duration.ofHours(168)).plus(Duration.ofMinutes(2)), "BUYER_CONFIRMED_RECEIVED");
        UUID grocOut = createOrder(buyer.id(), shop, groceryItem, "PRODUCT", "COMPLETED", "FIXED", 15000L, 200000L,
                now.minus(Duration.ofDays(9)), now.minus(Duration.ofHours(168)).minus(Duration.ofMinutes(2)), "BUYER_CONFIRMED_RECEIVED");
        assertOpenComplaint(buyer, grocIn, 201, "GROCERY_HOME", "WITHIN_WINDOW");
        assertOpenComplaint(buyer, grocOut, 422, null, null);

        // 3. RESALE (48h): inside (47h58m) -> 201; outside (48h02m) -> 422
        UUID resaleIn = createOrder(buyer.id(), shop, resaleItem, "PRODUCT", "COMPLETED", "FIXED", 20000L, 300000L,
                now.minus(Duration.ofHours(52)), now.minus(Duration.ofHours(48)).plus(Duration.ofMinutes(2)), "BUYER_CONFIRMED_RECEIVED");
        UUID resaleOut = createOrder(buyer.id(), shop, resaleItem, "PRODUCT", "COMPLETED", "FIXED", 20000L, 300000L,
                now.minus(Duration.ofHours(54)), now.minus(Duration.ofHours(48)).minus(Duration.ofMinutes(2)), "BUYER_CONFIRMED_RECEIVED");
        assertOpenComplaint(buyer, resaleIn, 201, "RESALE", "WITHIN_WINDOW");
        assertOpenComplaint(buyer, resaleOut, 422, null, null);

        // 4. SERVICE (24h): inside (23h58m) -> 201; outside (24h02m) -> 422
        UUID svcIn = createOrder(buyer.id(), shop, serviceItem, "SERVICE", "COMPLETED", "NOT_APPLICABLE", null, 250000L,
                now.minus(Duration.ofHours(30)), now.minus(Duration.ofHours(24)).plus(Duration.ofMinutes(2)), "PROVIDER_MARKED_PERFORMED");
        UUID svcOut = createOrder(buyer.id(), shop, serviceItem, "SERVICE", "COMPLETED", "NOT_APPLICABLE", null, 250000L,
                now.minus(Duration.ofHours(32)), now.minus(Duration.ofHours(24)).minus(Duration.ofMinutes(2)), "PROVIDER_MARKED_PERFORMED");
        assertOpenComplaint(buyer, svcIn, 201, "SERVICE", "WITHIN_WINDOW");
        assertOpenComplaint(buyer, svcOut, 422, null, null);

        // 5. Legacy order created 30 days ago WITHOUT received timestamp -> MUST NOT auto-reject using created_at!
        UUID missingTsOrder = createOrder(buyer.id(), shop, freshItem, "PRODUCT", "DELIVERY_ISSUE_REPORTED", "FIXED", 10000L, 50000L,
                now.minus(Duration.ofDays(30)), null, null);
        JsonNode missingRes = assertOpenComplaint(buyer, missingTsOrder, 201, "FRESH_FOOD", "MISSING_TIMESTAMP");
        assertThat(missingRes.path("supportCase").path("manualReviewRequired").asBoolean()).isTrue();
        assertThat(missingRes.path("supportCase").path("policyAnchorAt").isNull()).isTrue();
    }

    private JsonNode assertOpenComplaint(Actor buyer, UUID orderId, int expectedStatus, String expectedGroup, String expectedWindowStatus) throws Exception {
        var res = http.perform(post("/api/v1/me/support-cases")
                        .header("Authorization", buyer.bearer())
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "orderId", orderId.toString(),
                                "category", "QUALITY_DEFECT",
                                "subject", "Kiem tra ranh gioi thoi han",
                                "description", "Noi dung mo ta khieu nai de kiem thu ranh gioi chinh sach.",
                                "requestedRemedy", "SUPPORT_REVIEW"))))
                .andExpect(status().is(expectedStatus))
                .andReturn().getResponse().getContentAsString();
        JsonNode body = json.readTree(res);
        if (expectedStatus == 201) {
            assertThat(body.path("supportCase").path("policyGroup").asText()).isEqualTo(expectedGroup);
            assertThat(body.path("supportCase").path("windowStatus").asText()).isEqualTo(expectedWindowStatus);
        }
        return body;
    }

    @Test
    void enforcesFixedFourGroupRbacAndAuditsGroupAssignments() throws Exception {
        Actor sysAdmin = createUser("Root Admin", true);
        Actor supportUser = createUser("Support Only", false);
        Actor modUser = createUser("Moderation Only", false);
        Actor financeUser = createUser("Finance Only", false);

        http.perform(put("/api/v1/admin/access/groups/{userId}", supportUser.id())
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("groups", List.of("SUPPORT"), "reason", "Scope CSKH"))))
                .andExpect(status().isOk());
        http.perform(put("/api/v1/admin/access/groups/{userId}", modUser.id())
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("groups", List.of("MODERATION"), "reason", "Scope Mod"))))
                .andExpect(status().isOk());
        http.perform(put("/api/v1/admin/access/groups/{userId}", financeUser.id())
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("groups", List.of("FINANCE"), "reason", "Scope Finance"))))
                .andExpect(status().isOk());

        // SUPPORT: can read support cases & FAQs, CANNOT grant finance-access, CANNOT read billing/access groups, CANNOT moderate, CANNOT edit settings
        http.perform(get("/api/v1/admin/support-cases").header("Authorization", supportUser.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/admin/billing/overview").header("Authorization", supportUser.bearer()))
                .andExpect(status().isForbidden());
        http.perform(post("/api/v1/admin/billing/finance-access/{userId}", financeUser.id())
                        .header("Authorization", supportUser.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("role", "READER"))))
                .andExpect(status().isForbidden());
        http.perform(get("/api/v1/admin/access/groups").header("Authorization", supportUser.bearer()))
                .andExpect(status().isForbidden());
        http.perform(put("/api/v1/admin/access/groups/{userId}", financeUser.id())
                        .header("Authorization", supportUser.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("groups", List.of("SYSTEM_ADMIN")))))
                .andExpect(status().isForbidden());
        http.perform(get("/api/v1/admin/moderation-cases").header("Authorization", supportUser.bearer()))
                .andExpect(status().isForbidden());
        http.perform(patch("/api/v1/admin/settings/order.confirmation_timeout_minutes")
                        .header("Authorization", supportUser.bearer())
                        .header("If-Match", "\"v0\"")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("scopeType", "GLOBAL", "value", "30", "reason", "Denied"))))
                .andExpect(status().isForbidden());

        // MODERATION: can read moderation queue, CANNOT access support cases or finance-access or CMS write
        http.perform(get("/api/v1/admin/moderation-cases").header("Authorization", modUser.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/admin/support-cases").header("Authorization", modUser.bearer()))
                .andExpect(status().isForbidden());
        http.perform(get("/api/v1/admin/billing/overview").header("Authorization", modUser.bearer()))
                .andExpect(status().isForbidden());
        http.perform(put("/api/v1/admin/access/groups/{userId}", supportUser.id())
                        .header("Authorization", modUser.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("groups", List.of("SYSTEM_ADMIN")))))
                .andExpect(status().isForbidden());

        // FINANCE: can read billing overview & operational report, CANNOT access moderation or support cases
        http.perform(get("/api/v1/admin/billing/overview").header("Authorization", financeUser.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/admin/reports/operations").header("Authorization", financeUser.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/admin/moderation-cases").header("Authorization", financeUser.bearer()))
                .andExpect(status().isForbidden());
        http.perform(get("/api/v1/admin/support-cases").header("Authorization", financeUser.bearer()))
                .andExpect(status().isForbidden());

        // Verify audit logs for group assignments
        auditLogs.flush();
        Long groupAudits = jdbc.queryForObject(
                "select count(*) from audit_logs where action = 'ADMIN_GROUPS_UPDATED' and actor_user_id = ?",
                Long.class, sysAdmin.id());
        assertThat(groupAudits).isEqualTo(3L);
    }

    @Test
    void verifiesSupportKnowledgePublicFaqsAndStorefrontCmsIfMatchConcurrency() throws Exception {
        Actor sysAdmin = createUser("CMS Admin", true);

        // Create FAQ and verify public endpoint serves it
        var faqRes = http.perform(post("/api/v1/admin/support/faqs")
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "category", "RETURNS",
                                "question", "Cau hoi FAQ kiem thu Phase 05?",
                                "answer", "Tra loi duoc luu that trong PostgreSQL.",
                                "published", true,
                                "sortOrder", 99))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String faqId = json.readTree(faqRes).path("id").asText();

        String publicFaqs = http.perform(get("/api/v1/support/faqs"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(publicFaqs).contains("Cau hoi FAQ kiem thu Phase 05?");

        http.perform(delete("/api/v1/admin/support/faqs/{faqId}", faqId).header("Authorization", sysAdmin.bearer()))
                .andExpect(status().isNoContent());

        // CMS Block update with If-Match optimistic concurrency + public read
        // Shared auth fixtures can truncate users CASCADE, including the CMS seed rows.
        jdbc.update("""
                insert into storefront_cms_blocks (slot_key, title, updated_at)
                values ('SITE_NOTICE', 'Test notice', now()) on conflict do nothing
                """);
        jdbc.update("""
                insert into storefront_seo_config
                  (config_key, site_title, meta_description, og_title, og_description, canonical_base_url, updated_at)
                values ('DEFAULT', 'Test', 'Test', 'Test', 'Test', 'https://example.invalid', now())
                on conflict do nothing
                """);
        var adminCms = json.readTree(http.perform(get("/api/v1/admin/storefront-cms")
                        .header("Authorization", sysAdmin.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());

        String currentEtag = "";
        for (JsonNode b : adminCms.path("blocks")) {
            if ("SITE_NOTICE".equals(b.path("slotKey").asText())) {
                currentEtag = b.path("etag").asText();
            }
        }
        assertThat(currentEtag).isNotBlank();

        // Missing If-Match -> 428
        http.perform(put("/api/v1/admin/storefront-cms/blocks/SITE_NOTICE")
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("title", "Thong bao moi", "enabled", true))))
                .andExpect(status().isPreconditionRequired());

        // Valid If-Match -> 200 & ETag bumped
        http.perform(put("/api/v1/admin/storefront-cms/blocks/SITE_NOTICE")
                        .header("Authorization", sysAdmin.bearer())
                        .header("If-Match", currentEtag)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "title", "Thong bao Phase 05 dang hoat dong",
                                "subtitle", "Noi dung luu trong DB that",
                                "enabled", true))))
                .andExpect(status().isOk())
                .andExpect(header().exists("ETag"));

        // Stale If-Match -> 409 Conflict
        http.perform(put("/api/v1/admin/storefront-cms/blocks/SITE_NOTICE")
                        .header("Authorization", sysAdmin.bearer())
                        .header("If-Match", currentEtag)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("title", "Ghi de xung dot", "enabled", true))))
                .andExpect(status().isConflict());

        // Public storefront reads the live enabled SITE_NOTICE
        String publicCms = http.perform(get("/api/v1/storefront/cms"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(publicCms).contains("Thong bao Phase 05 dang hoat dong");
    }

    @Test
    void verifiesMerchantPromotionDraftsIsolationAndOperationalReportCsvShippingNullsAndReputation() throws Exception {
        Actor sysAdmin = createUser("Ops Admin", true);
        Actor buyerNew = createUser("New Buyer", false);
        Actor buyerWarn = createUser("Low Rep Buyer", false);
        Actor sellerA = createUser("Promo Seller A", false);
        Actor sellerB = createUser("Promo Seller B", false);

        UUID areaA = createArea("Quan Binh Thanh", "binh-thanh");
        UUID areaB = createArea("Quan Tan Binh", "tan-binh");
        MerchantSeed shopA = createMerchantWithOwner(sellerA.id(), "Shop Promo A", areaA);
        MerchantSeed shopB = createMerchantWithOwner(sellerB.id(), "Shop Promo B", areaB);

        // 1. POL-04: Merchant-funded promotion draft saved, isolated from other merchant, 0 VND platform budget
        var draftRes = http.perform(post("/api/v1/merchants/{mId}/promotion-drafts", shopA.merchantId())
                        .header("Authorization", sellerA.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "code", "SHOPA15",
                                "title", "Giam 15% khai truong chi nhanh",
                                "discountType", "PERCENT",
                                "discountValue", 15,
                                "minOrderVnd", 100000))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode draftJson = json.readTree(draftRes);
        String draftId = draftJson.path("id").asText();
        assertThat(draftJson.path("fundingSource").asText()).isEqualTo("MERCHANT_ONLY");
        assertThat(draftJson.path("platformBudgetVnd").asLong()).isEqualTo(0L);
        assertThat(draftJson.path("checkoutApplicationEnabled").asBoolean()).isFalse();

        // Merchant B cannot read or modify Merchant A's draft
        http.perform(get("/api/v1/merchants/{mId}/promotion-drafts", shopA.merchantId())
                        .header("Authorization", sellerB.bearer()))
                .andExpect(status().isNotFound());
        http.perform(put("/api/v1/merchants/{mId}/promotion-drafts/{dId}", shopA.merchantId(), draftId)
                        .header("Authorization", sellerB.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "code", "HACKED", "title", "Hack", "discountType", "PERCENT", "discountValue", 10))))
                .andExpect(status().isNotFound());

        // Admin reads promotion drafts cleanly
        String adminDrafts = http.perform(get("/api/v1/admin/promotion-drafts").header("Authorization", sysAdmin.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(adminDrafts).contains("SHOPA15");

        // 2. POL-06 & POL-07: Operational report + CSV filter parity + NEGOTIATED null preservation + POL-02 direct payment
        UUID cat = createCategory("Do gia dung", "gia-dung-rp", "PRODUCT");
        UUID itemA = createCatalogItem(shopA.merchantId(), cat, "PRODUCT", "STANDARD", "Am sieu toc");
        UUID itemB = createCatalogItem(shopB.merchantId(), cat, "PRODUCT", "STANDARD", "Quat ban");
        Instant now = Instant.now();

        UUID negotiatedOrderId = createOrder(buyerNew.id(), shopA, itemA, "PRODUCT", "COMPLETED",
                "NEGOTIATED", null, 180000L, now.minus(Duration.ofHours(5)), now.minus(Duration.ofHours(2)), "BUYER_CONFIRMED_RECEIVED");
        createOrder(buyerNew.id(), shopB, itemB, "PRODUCT", "CONFIRMED",
                "FIXED", 20000L, 250000L, now.minus(Duration.ofHours(3)), null, null);

        // Record direct payment separately from COMPLETED status (POL-02)
        http.perform(put("/api/v1/admin/orders/{orderId}/direct-payment", negotiatedOrderId)
                        .header("Authorization", sysAdmin.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "paymentStatus", "CONFIRMED_DIRECT",
                                "basis", "Khach da tra tien mat COD cho shipper cua hang"))))
                .andExpect(status().isOk());

        // Filter by shopA & areaA -> must include ONLY negotiatedOrderId, preserve shippingFeeVnd=null & totalAmountVnd=null
        var reportRes = http.perform(get("/api/v1/admin/reports/operations")
                        .param("days", "30")
                        .param("merchantId", shopA.merchantId().toString())
                        .param("locationAreaId", areaA.toString())
                        .header("Authorization", sysAdmin.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode reportJson = json.readTree(reportRes);
        assertThat(reportJson.path("ordersCount").asLong()).isEqualTo(1L);
        assertThat(reportJson.path("platformCommissionVnd").asLong()).isEqualTo(0L);
        assertThat(reportJson.path("negotiatedShippingOrdersCount").asLong()).isEqualTo(1L);
        assertThat(reportJson.path("directPaymentConfirmedCount").asLong()).isEqualTo(1L);
        JsonNode row0 = reportJson.path("items").get(0);
        assertThat(row0.path("shippingFeeType").asText()).isEqualTo("NEGOTIATED");
        assertThat(row0.path("shippingFeeVnd").isNull()).isTrue();
        assertThat(row0.path("totalAmountVnd").isNull()).isTrue();
        assertThat(row0.path("knownTotalVnd").asLong()).isEqualTo(180000L);
        assertThat(row0.path("directPaymentStatus").asText()).isEqualTo("CONFIRMED_DIRECT");

        // Synchronized CSV export with exact same filters -> header + 1 data row, blank shipping_fee_vnd/total_amount_vnd
        String csv = http.perform(get("/api/v1/admin/reports/operations/export")
                        .param("days", "30")
                        .param("merchantId", shopA.merchantId().toString())
                        .param("locationAreaId", areaA.toString())
                        .header("Authorization", sysAdmin.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String[] csvLines = csv.trim().split("\\r?\\n");
        assertThat(csvLines).hasSize(2);
        assertThat(csvLines[1]).contains("NEGOTIATED,,180000,,0,");
        assertThat(csvLines[1]).contains("CONFIRMED_DIRECT");

        // 3. POL-07: Reputation warnings — new account shows "Chưa đủ dữ liệu", low completion shows warning without suspending account
        jdbc.update(
                """
                insert into user_reputation_stats (user_id, eligible_order_count, completed_order_count, completion_rate_basis_points, updated_at)
                values (?, 10, 4, 4000, ?)
                on conflict (user_id) do update set eligible_order_count = 10, completed_order_count = 4, completion_rate_basis_points = 4000
                """,
                buyerWarn.id(), Timestamp.from(now));

        var repJson = json.readTree(http.perform(get("/api/v1/admin/reputation/users").header("Authorization", sysAdmin.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());

        JsonNode newBuyerRep = null;
        JsonNode warnBuyerRep = null;
        for (JsonNode n : repJson) {
            if (buyerNew.id().toString().equals(n.path("userId").asText())) newBuyerRep = n;
            if (buyerWarn.id().toString().equals(n.path("userId").asText())) warnBuyerRep = n;
        }
        assertThat(newBuyerRep).isNotNull();
        assertThat(newBuyerRep.path("insufficientData").asBoolean()).isTrue();
        assertThat(newBuyerRep.path("statusLabelVi").asText()).isEqualTo("Chưa đủ dữ liệu");
        assertThat(newBuyerRep.path("warningFlag").asBoolean()).isFalse();

        assertThat(warnBuyerRep).isNotNull();
        assertThat(warnBuyerRep.path("insufficientData").asBoolean()).isFalse();
        assertThat(warnBuyerRep.path("warningFlag").asBoolean()).isTrue();
        assertThat(warnBuyerRep.path("accountStatus").asText()).isEqualTo("ACTIVE");
    }
}
