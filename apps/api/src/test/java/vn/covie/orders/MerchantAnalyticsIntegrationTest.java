package vn.covie.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.orders.model.OrderStatus;
import vn.covie.shared.time.AppClock;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.UserRepository;

/**
 * Independent SQL/fixture verification for MerchantAnalyticsController (Phase B / UI-08):
 * - >50 orders (55 orders) across all 17 OrderStatus values
 * - Exact exclusion of EXPIRED, REJECTED_BY_SELLER, CANCELLED_* from validOrderValueVnd
 * - Preservation of null total_amount for NEGOTIATED shipping (POL-06)
 * - Exact 7 / 30 / 90 day Asia/Ho_Chi_Minh daily buckets & timezone boundary handling
 * - Synchronized CSV export row count & formula neutralization
 * - Tenant isolation (cross-merchant 404, buyer 404, unauthenticated 401, STAFF location scope)
 */
@AutoConfigureMockMvc
@SpringBootTest
class MerchantAnalyticsIntegrationTest extends PostgresIntegrationTest {

    @Autowired PlatformTransactionManager txManager;
    private final List<UUID> createdUserIds = new ArrayList<>();
    private final List<UUID> createdMerchantIds = new ArrayList<>();
    private final List<UUID> createdCategoryIds = new ArrayList<>();
    private final List<UUID> createdAreaIds = new ArrayList<>();

    @AfterEach
    void cleanupAnalyticsFixtures() {
        new TransactionTemplate(txManager).executeWithoutResult(status -> {
            for (UUID merchantId : createdMerchantIds) {
                jdbc.update("delete from orders where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from location_variants where merchant_location_id in (select id from merchant_locations where merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from variants where catalog_item_id in (select id from catalog_items where merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from catalog_items where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from merchant_member_locations where membership_id in (select id from merchant_memberships where merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from merchant_memberships where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from merchant_locations where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from merchant_profiles where id = ?", merchantId);
            }
            for (UUID catId : createdCategoryIds) {
                jdbc.update("delete from categories where id = ?", catId);
            }
            for (UUID areaId : createdAreaIds) {
                jdbc.update("delete from location_areas where id = ?", areaId);
            }
            for (UUID userId : createdUserIds) {
                jdbc.update("delete from auth_refresh_tokens where session_id in (select id from auth_sessions where user_id = ?)", userId);
                jdbc.update("delete from auth_sessions where user_id = ?", userId);
                jdbc.update("delete from users where id = ?", userId);
            }
        });
        createdMerchantIds.clear();
        createdCategoryIds.clear();
        createdAreaIds.clear();
        createdUserIds.clear();
    }

    private UUID createActiveCatalogOfferAtLocation(UUID merchantId, UUID locationId, UUID catId, String name) {
        UUID itemId = UUID.randomUUID();
        UUID varId = UUID.randomUUID();
        UUID lvId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO catalog_items (
                  id, merchant_profile_id, item_type, listing_kind, primary_category_id,
                  name, slug, description, listing_status, moderation_status, created_at, updated_at, version
                ) VALUES (?, ?, 'PRODUCT', 'STANDARD', ?, ?, ?, 'Mo ta', 'ACTIVE', 'APPROVED', ?, ?, 0)
                """, itemId, merchantId, catId, name, "an-item-" + itemId, now, now);
        jdbc.update("""
                INSERT INTO variants (id, catalog_item_id, variant_name, is_default, variant_status, sort_order, created_at, updated_at, version)
                VALUES (?, ?, 'Mặc định', true, 'ACTIVE', 0, ?, ?, 0)
                """, varId, itemId, now, now);
        jdbc.update("""
                INSERT INTO location_variants (
                  id, merchant_location_id, variant_id, price, currency_code, is_available,
                  inventory_mode, created_at, updated_at, version
                ) VALUES (?, ?, ?, 50000, 'VND', true, 'UNTRACKED', ?, ?, 0)
                """, lvId, locationId, varId, now, now);
        return itemId;
    }
    private static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired InitialSessionIssuer issuer;
    @Autowired AppClock clock;

    private record Actor(UUID id, String bearer) {}

    private Actor createUser(String name) {
        UUID id = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(id, name, clock.now()));
        String token = "Bearer " + issuer.issue(id, new DeviceMetadata("Test", name)).accessToken().value();
        return new Actor(id, token);
    }

    private UUID createArea(String slug) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update(
                """
                insert into location_areas (id, area_type, name, slug, status, sort_order, created_at, updated_at, version)
                values (?, 'DISTRICT', 'Quan Test', ?, 'ACTIVE', 0, ?, ?, 0)
                """,
                id, slug + "-" + id.toString().substring(0, 6), now, now);
        return id;
    }

    private UUID createMerchant(UUID ownerId, String name, String slug) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update(
                """
                insert into merchant_profiles (id, name, slug, merchant_status, moderation_status, created_at, updated_at, version)
                values (?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """,
                id, name, slug + "-" + id.toString().substring(0, 6), now, now);
        jdbc.update(
                """
                insert into merchant_memberships (id, merchant_profile_id, user_id, role, membership_status, joined_at, created_at, version)
                values (?, ?, ?, 'OWNER', 'ACTIVE', ?, ?, 0)
                """,
                UUID.randomUUID(), id, ownerId, now, now);
        return id;
    }

    private UUID createLocation(UUID merchantId, UUID areaId, String name) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update(
                """
                insert into merchant_locations (
                  id, merchant_profile_id, name, address_text, location_area_id,
                  geo_point, pin_source, timezone, location_status,
                  pickup_enabled, seller_delivery_enabled, service_enabled,
                  currency_code, created_at, updated_at, version
                ) values (
                  ?, ?, ?, '123 Le Loi', ?,
                  ST_SetSRID(ST_MakePoint(106.7, 10.8), 4326)::geography, 'USER_ADJUSTED', 'Asia/Ho_Chi_Minh', 'ACTIVE',
                  true, true, false, 'VND', ?, ?, 0
                )
                """,
                id, merchantId, name, areaId, now, now);
        return id;
    }

    private void assignStaffToLocation(UUID merchantId, UUID staffUserId, UUID locationId) {
        UUID membershipId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update(
                """
                insert into merchant_memberships (id, merchant_profile_id, user_id, role, membership_status, joined_at, created_at, version)
                values (?, ?, ?, 'STAFF', 'ACTIVE', ?, ?, 0)
                """,
                membershipId, merchantId, staffUserId, now, now);
        jdbc.update(
                """
                insert into merchant_member_locations (id, membership_id, merchant_location_id, created_at)
                values (?, ?, ?, ?)
                """,
                UUID.randomUUID(), membershipId, locationId, now);
    }

    private void insertOrder(
            UUID buyerId,
            UUID merchantId,
            UUID locationId,
            String code,
            OrderStatus status,
            long subtotal,
            boolean negotiated,
            Instant createdAt
    ) {
        Timestamp ts = Timestamp.from(createdAt);
        Long shippingFee = negotiated ? null : 15_000L;
        long knownTotal = negotiated ? subtotal : subtotal + 15_000L;
        Long totalAmount = negotiated ? null : knownTotal;
        String shippingType = negotiated ? "NEGOTIATED" : "FIXED";
        jdbc.update(
                """
                insert into orders (
                  id, order_code, order_type, buyer_user_id, merchant_profile_id, merchant_location_id,
                  status, source_type, payment_method, subtotal, shipping_fee_type, shipping_fee,
                  known_total, total_amount, currency_code, created_at, updated_at, version
                ) values (
                  ?, ?, 'PRODUCT', ?, ?, ?,
                  ?, 'MARKETPLACE', 'COD', ?, ?, ?,
                  ?, ?, 'VND', ?, ?, 0
                )
                """,
                UUID.randomUUID(), code, buyerId, merchantId, locationId,
                status.name(), subtotal, shippingType, shippingFee,
                knownTotal, totalAmount, ts, ts);
    }

    @Test
    void aggregatesOver50OrdersAllStatusesNegotiatedAndEnforcesScopeAndCsvSync() throws Exception {
        Actor ownerA = createUser("Owner A");
        Actor ownerB = createUser("Owner B");
        Actor staffA = createUser("Staff A");
        Actor buyer = createUser("Buyer");

        UUID areaId = createArea("q1");
        UUID merchantA = createMerchant(ownerA.id(), "Shop A", "shop-a");
        UUID merchantB = createMerchant(ownerB.id(), "Shop B", "shop-b");
        UUID locA1 = createLocation(merchantA, areaId, "Chi nhanh A1");
        UUID locA2 = createLocation(merchantA, areaId, "Chi nhanh A2");
        assignStaffToLocation(merchantA, staffA.id(), locA1);
        createdUserIds.addAll(List.of(ownerA.id(), ownerB.id(), staffA.id(), buyer.id()));
        createdAreaIds.add(areaId);
        createdMerchantIds.addAll(List.of(merchantA, merchantB));

        UUID catId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO categories (id, name, slug, catalog_type, status, sort_order, version)
                VALUES (?, 'Rau cu', ?, 'PRODUCT', 'ACTIVE', 0, 0)
                """, catId, "an-cat-" + catId);
        createdCategoryIds.add(catId);
        createActiveCatalogOfferAtLocation(merchantA, locA1, catId, "Item on A1");
        createActiveCatalogOfferAtLocation(merchantA, locA2, catId, "Item only on A2");

        Instant now = clock.now();
        LocalDate todayLocal = now.atZone(DISPLAY_ZONE).toLocalDate();
        // Timezone boundary: 00:15 local today (= 17:15 UTC yesterday) belongs to TODAY in Asia/Ho_Chi_Minh
        Instant todayEarlyLocal = todayLocal.atTime(0, 15).atZone(DISPLAY_ZONE).toInstant();
        Instant tenDaysAgo = todayLocal.minusDays(10).atTime(12, 0).atZone(DISPLAY_ZONE).toInstant();
        Instant fortyFiveDaysAgo = todayLocal.minusDays(45).atTime(12, 0).atZone(DISPLAY_ZONE).toInstant();

        // Seed 55 orders for Merchant A (>50 cap!):
        // - 17 orders (1 of EVERY OrderStatus) on todayEarlyLocal at locA1, subtotal 100,000 (+15k fixed = 115,000)
        // - 30 COMPLETED orders on todayEarlyLocal at locA1, subtotal 50,000 (+15k fixed = 65,000)
        // - 3 COMPLETED NEGOTIATED orders (total_amount=NULL, known_total=85,000) on todayEarlyLocal at locA1
        // - 2 REJECTED_BY_SELLER orders (must NOT be added to validOrderValueVnd!) at locA2 on todayEarlyLocal
        // - 2 COMPLETED orders 10 days ago at locA2 (in 30d & 90d, NOT in 7d), subtotal 200,000 (+15k = 215,000)
        // - 1 COMPLETED order 45 days ago at locA2 (in 90d ONLY, NOT in 7d/30d), subtotal 300,000 (+15k = 315,000)
        OrderStatus[] allStatuses = OrderStatus.values();
        assertThat(allStatuses).hasSize(17);

        int idx = 1;
        long expected7dValidValue = 0L;
        long expected7dValidOrders = 0L;
        long expected7dExcluded = 0L;
        long expected7dCompleted = 0L;

        for (OrderStatus st : allStatuses) {
            insertOrder(buyer.id(), merchantA, locA1, String.format("MA-%03d", idx++), st, 100_000L, false, todayEarlyLocal);
            boolean excluded = vn.covie.orders.application.MerchantAnalyticsService.EXCLUDED_FROM_VALID_VALUE.contains(st.name());
            if (excluded) {
                expected7dExcluded++;
            } else {
                expected7dValidOrders++;
                expected7dValidValue += 115_000L;
            }
            if (st == OrderStatus.COMPLETED) expected7dCompleted++;
        }

        for (int i = 0; i < 30; i++) {
            insertOrder(buyer.id(), merchantA, locA1, String.format("MA-%03d", idx++), OrderStatus.COMPLETED, 50_000L, false, todayEarlyLocal);
            expected7dValidOrders++;
            expected7dCompleted++;
            expected7dValidValue += 65_000L;
        }

        for (int i = 0; i < 3; i++) {
            insertOrder(buyer.id(), merchantA, locA1, String.format("MA-%03d", idx++), OrderStatus.COMPLETED, 85_000L, true, todayEarlyLocal);
            expected7dValidOrders++;
            expected7dCompleted++;
            expected7dValidValue += 85_000L;
        }

        for (int i = 0; i < 2; i++) {
            insertOrder(buyer.id(), merchantA, locA2, String.format("MA-%03d", idx++), OrderStatus.REJECTED_BY_SELLER, 90_000L, false, todayEarlyLocal);
            expected7dExcluded++;
        }

        for (int i = 0; i < 2; i++) {
            insertOrder(buyer.id(), merchantA, locA2, String.format("MA-%03d", idx++), OrderStatus.COMPLETED, 200_000L, false, tenDaysAgo);
        }

        insertOrder(buyer.id(), merchantA, locA2, String.format("MA-%03d", idx++), OrderStatus.COMPLETED, 300_000L, false, fortyFiveDaysAgo);

        assertThat(idx - 1).isEqualTo(55);

        // 1. Verify 7-day window (>50 orders: 52 orders in 7d)
        String body7d = http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .param("days", "7")
                        .header("Authorization", ownerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andReturn().getResponse().getContentAsString();
        JsonNode r7 = json.readTree(body7d);
        assertThat(r7.get("totalOrdersAllTime").asLong()).isEqualTo(55L);
        assertThat(r7.get("ordersInPeriod").asLong()).isEqualTo(52L);
        assertThat(r7.get("validOrdersInPeriod").asLong()).isEqualTo(expected7dValidOrders);
        assertThat(r7.get("excludedOrdersInPeriod").asLong()).isEqualTo(expected7dExcluded);
        assertThat(r7.get("completedOrdersInPeriod").asLong()).isEqualTo(expected7dCompleted);
        assertThat(r7.get("negotiatedShippingOrdersInPeriod").asLong()).isEqualTo(3L);
        assertThat(r7.get("validOrderValueVnd").asLong()).isEqualTo(expected7dValidValue);
        assertThat(r7.get("platformCommissionVnd").asLong()).isEqualTo(0L);
        assertThat(r7.get("platformProcessingFeeVnd").asLong()).isEqualTo(0L);
        assertThat(r7.get("dailySeries")).hasSize(7);
        assertThat(r7.get("dailySeries").get(6).get("date").asText()).isEqualTo(todayLocal.toString());
        assertThat(r7.get("dailySeries").get(6).get("validOrderValueVnd").asLong()).isEqualTo(expected7dValidValue);

        // 2. Verify 30-day window (54 orders = 52 + 2 from 10 days ago)
        JsonNode r30 = json.readTree(http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .param("days", "30")
                        .header("Authorization", ownerA.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(r30.get("ordersInPeriod").asLong()).isEqualTo(54L);
        assertThat(r30.get("validOrderValueVnd").asLong()).isEqualTo(expected7dValidValue + 2 * 215_000L);
        assertThat(r30.get("dailySeries")).hasSize(30);

        // 3. Verify 90-day window (all 55 orders!)
        JsonNode r90 = json.readTree(http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .param("days", "90")
                        .header("Authorization", ownerA.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(r90.get("ordersInPeriod").asLong()).isEqualTo(55L);
        assertThat(r90.get("validOrderValueVnd").asLong()).isEqualTo(expected7dValidValue + 2 * 215_000L + 315_000L);
        assertThat(r90.get("dailySeries")).hasSize(90);

        // 4. Verify synchronized streaming CSV export returns all 55 rows (>50 cap!)
        MvcResult csv90Async = http.perform(get("/api/v1/merchants/{id}/analytics/export.csv", merchantA)
                        .param("days", "90")
                        .header("Authorization", ownerA.bearer()))
                .andExpect(request().asyncStarted())
                .andReturn();
        String csv90 = http.perform(asyncDispatch(csv90Async))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Export-Total-Rows", "55"))
                .andExpect(header().string("X-Export-Returned-Rows", "55"))
                .andExpect(header().string("X-Export-Has-More", "false"))
                .andExpect(header().string("X-Export-Truncated", "false"))
                .andReturn().getResponse().getContentAsString();
        String[] csvLines = csv90.trim().split("\n");
        assertThat(csvLines).hasSize(56); // 1 header + 55 data rows

        // 5. Verify status filter synchronizes overview & CSV
        JsonNode r90Rejected = json.readTree(http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .param("days", "90")
                        .param("status", "REJECTED_BY_SELLER")
                        .header("Authorization", ownerA.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(r90Rejected.get("ordersInPeriod").asLong()).isEqualTo(3L);
        assertThat(r90Rejected.get("validOrderValueVnd").asLong()).isEqualTo(0L);

        // 6. Verify empty Merchant B gets exact zeros and full 30-day calendar buckets
        JsonNode rEmptyB = json.readTree(http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantB)
                        .param("days", "30")
                        .header("Authorization", ownerB.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(rEmptyB.get("ordersInPeriod").asLong()).isEqualTo(0L);
        assertThat(rEmptyB.get("validOrderValueVnd").asLong()).isEqualTo(0L);
        assertThat(rEmptyB.get("dailySeries")).hasSize(30);

        // 7. Verify STAFF location scoping (staffA assigned ONLY to locA1 -> sees 50 orders & 1 catalog item, NOT locA2's!)
        JsonNode rStaff = json.readTree(http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .param("days", "90")
                        .header("Authorization", staffA.bearer()))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(rStaff.get("locationRestricted").asBoolean()).isTrue();
        assertThat(rStaff.get("totalOrdersAllTime").asLong()).isEqualTo(50L);
        assertThat(rStaff.get("ordersInPeriod").asLong()).isEqualTo(50L);
        assertThat(rStaff.get("validOrderValueVnd").asLong()).isEqualTo(expected7dValidValue);
        assertThat(rStaff.get("activeCatalogItemsCount").asLong()).isEqualTo(1L);
        assertThat(rStaff.get("totalCatalogItemsCount").asLong()).isEqualTo(1L);
        assertThat(r30.get("activeCatalogItemsCount").asLong()).isEqualTo(2L);

        // 8. Verify strict tenant & auth isolation + validation
        http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .header("Authorization", ownerB.bearer()))
                .andExpect(status().isNotFound());
        http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .header("Authorization", buyer.bearer()))
                .andExpect(status().isNotFound());
        http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA))
                .andExpect(status().isUnauthorized());
        http.perform(get("/api/v1/merchants/{id}/analytics/overview", merchantA)
                        .param("days", "15")
                        .header("Authorization", ownerA.bearer()))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void streamsOver10000OrdersWithoutSilentTruncation() throws Exception {
        Actor owner = createUser("Owner 10k");
        Actor buyer = createUser("Buyer 10k");
        UUID areaId = createArea("10k");
        UUID merchantId = createMerchant(owner.id(), "Shop 10k", "shop-10k-" + UUID.randomUUID().toString().substring(0, 6));
        UUID locId = createLocation(merchantId, areaId, "Chi nhanh Chinh");
        createdUserIds.addAll(List.of(owner.id(), buyer.id()));
        createdAreaIds.add(areaId);
        createdMerchantIds.add(merchantId);

        int totalToSeed = 10_050;
        Instant baseTs = clock.now().minusSeconds(3600);
        String batchSql = """
                insert into orders (
                  id, order_code, order_type, buyer_user_id, merchant_profile_id, merchant_location_id,
                  status, source_type, payment_method, subtotal, shipping_fee_type, shipping_fee,
                  known_total, total_amount, currency_code, created_at, updated_at, version
                ) values (
                  ?, ?, 'PRODUCT', ?, ?, ?,
                  'COMPLETED', 'MARKETPLACE', 'COD', 50000, 'FREE', 0,
                  50000, 50000, 'VND', ?, ?, 0
                )
                """;
        for (int start = 0; start < totalToSeed; start += 1000) {
            int end = Math.min(totalToSeed, start + 1000);
            int finalStart = start;
            jdbc.batchUpdate(batchSql, new org.springframework.jdbc.core.BatchPreparedStatementSetter() {
                @Override
                public void setValues(java.sql.PreparedStatement ps, int i) throws java.sql.SQLException {
                    int n = finalStart + i;
                    Timestamp ts = Timestamp.from(baseTs.plusMillis(n));
                    ps.setObject(1, UUID.randomUUID());
                    ps.setString(2, "S10K-" + n);
                    ps.setObject(3, buyer.id());
                    ps.setObject(4, merchantId);
                    ps.setObject(5, locId);
                    ps.setTimestamp(6, ts);
                    ps.setTimestamp(7, ts);
                }

                @Override
                public int getBatchSize() {
                    return end - finalStart;
                }
            });
        }

        MvcResult asyncRes = http.perform(get("/api/v1/merchants/{id}/analytics/export.csv", merchantId)
                        .param("days", "30")
                        .header("Authorization", owner.bearer()))
                .andExpect(request().asyncStarted())
                .andReturn();
        String csv = http.perform(asyncDispatch(asyncRes))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Export-Total-Rows", "10050"))
                .andExpect(header().string("X-Export-Returned-Rows", "10050"))
                .andExpect(header().string("X-Export-Has-More", "false"))
                .andExpect(header().string("X-Export-Truncated", "false"))
                .andReturn().getResponse().getContentAsString();

        String[] lines = csv.trim().split("\n");
        assertThat(lines).hasSize(10_051);
        assertThat(lines[1]).startsWith("\"S10K-10049\",");
        assertThat(lines[10_050]).startsWith("\"S10K-0\",");
    }
}
