package vn.covie.inventory;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.util.Map;
import java.util.UUID;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.shared.time.AppClock;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.UserRepository;

@AutoConfigureMockMvc
@SpringBootTest
@Transactional
class InventoryMovementHistoryIntegrationTest extends PostgresIntegrationTest {

    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired InitialSessionIssuer issuer;
    @Autowired AppClock clock;
    @Autowired EntityManager em;

    private record Actor(UUID id, String bearer) {}

    private Actor createUser(String name) {
        UUID id = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(id, name, clock.now()));
        String token = "Bearer " + issuer.issue(id, new DeviceMetadata("Test", name)).accessToken().value();
        return new Actor(id, token);
    }

    private UUID createMerchant(UUID ownerId, String name) {
        UUID merchantId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO merchant_profiles (id, name, slug, merchant_status, moderation_status, created_at, updated_at, version)
                VALUES (?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """, merchantId, name, "m-" + merchantId, now, now);
        jdbc.update("""
                INSERT INTO merchant_memberships (id, merchant_profile_id, user_id, role, membership_status, joined_at, created_at, version)
                VALUES (?, ?, ?, 'OWNER', 'ACTIVE', ?, ?, 0)
                """, UUID.randomUUID(), merchantId, ownerId, now, now);
        return merchantId;
    }

    private void addMember(UUID merchantId, UUID userId, String role, UUID assignedLocationId) {
        UUID membershipId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO merchant_memberships (id, merchant_profile_id, user_id, role, membership_status, joined_at, created_at, version)
                VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, 0)
                """, membershipId, merchantId, userId, role, now, now);
        if (assignedLocationId != null) {
            jdbc.update("""
                    INSERT INTO merchant_member_locations (id, membership_id, merchant_location_id, created_at)
                    VALUES (?, ?, ?, ?)
                    """, UUID.randomUUID(), membershipId, assignedLocationId, now);
        }
    }

    private UUID createArea() {
        UUID areaId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO location_areas (id, area_type, name, slug, status, sort_order, created_at, updated_at, version)
                VALUES (?, 'DISTRICT', 'Thu Duc', ?, 'ACTIVE', 0, ?, ?, 0)
                """, areaId, "area-" + areaId, now, now);
        return areaId;
    }

    private UUID createLocation(UUID merchantId, UUID areaId, String name) {
        UUID locId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO merchant_locations (
                  id, merchant_profile_id, name, address_text, location_area_id,
                  geo_point, pin_source, timezone, location_status,
                  pickup_enabled, seller_delivery_enabled, service_enabled,
                  currency_code, created_at, updated_at, version
                ) VALUES (
                  ?, ?, ?, '100 Duong A', ?,
                  ST_SetSRID(ST_MakePoint(106.75, 10.82), 4326)::geography, 'USER_ADJUSTED', 'Asia/Ho_Chi_Minh', 'ACTIVE',
                  true, true, false, 'VND', ?, ?, 0
                )
                """, locId, merchantId, name, areaId, now, now);
        return locId;
    }

    private UUID createTrackedOffer(UUID merchantId, UUID locationId, String itemName) {
        UUID catId = UUID.randomUUID();
        UUID itemId = UUID.randomUUID();
        UUID varId = UUID.randomUUID();
        UUID lvId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO categories (id, name, slug, catalog_type, status, sort_order, version)
                VALUES (?, ?, ?, 'PRODUCT', 'ACTIVE', 0, 0)
                """, catId, "Cat-" + catId.toString().substring(0, 6), "cat-" + catId);
        jdbc.update("""
                INSERT INTO catalog_items (
                  id, merchant_profile_id, item_type, listing_kind, primary_category_id,
                  name, slug, description, listing_status, moderation_status, created_at, updated_at, version
                ) VALUES (?, ?, 'PRODUCT', 'STANDARD', ?, ?, ?, 'Mo ta', 'ACTIVE', 'APPROVED', ?, ?, 0)
                """, itemId, merchantId, catId, itemName, "item-" + itemId, now, now);
        jdbc.update("""
                INSERT INTO variants (id, catalog_item_id, variant_name, is_default, variant_status, sort_order, created_at, updated_at, version)
                VALUES (?, ?, 'Gói 1kg', true, 'ACTIVE', 0, ?, ?, 0)
                """, varId, itemId, now, now);
        jdbc.update("""
                INSERT INTO location_variants (
                  id, merchant_location_id, variant_id, price, currency_code, is_available,
                  inventory_mode, preparation_time_minutes, created_at, updated_at, version
                ) VALUES (?, ?, ?, 50000, 'VND', true, 'TRACKED', 15, ?, ?, 0)
                """, lvId, locationId, varId, now, now);
        jdbc.update("""
                INSERT INTO inventory_balances (location_variant_id, stock_on_hand, reserved_quantity, updated_at, version)
                VALUES (?, 10, 0, ?, 0)
                """, lvId, now);
        return lvId;
    }

    @Test
    void enforcesRoleLocationScopeAndFiltersRealInventoryMovements() throws Exception {
        Actor ownerA = createUser("Chủ Shop A");
        Actor managerA = createUser("Quản lý A");
        Actor staffA = createUser("Nhân viên A");
        Actor outsider = createUser("Người ngoài");

        UUID areaId = createArea();
        UUID merchantA = createMerchant(ownerA.id(), "Shop Nong San A");
        UUID loc1 = createLocation(merchantA, areaId, "Chi nhánh Quận 1");
        UUID loc2 = createLocation(merchantA, areaId, "Chi nhánh Quận 9");
        addMember(merchantA, managerA.id(), "MANAGER", null);
        addMember(merchantA, staffA.id(), "STAFF", loc1);

        UUID lv1 = createTrackedOffer(merchantA, loc1, "Gạo ST25");
        UUID lv2 = createTrackedOffer(merchantA, loc2, "Xoài Cát");

        // Owner adjusts loc1 (+5 stock-in, -2 stock-out) and loc2 (set-stock = 25)
        http.perform(post("/api/v1/merchants/{merchantId}/inventory/{lvId}/stock-in", merchantA, lv1)
                        .header(HttpHeaders.AUTHORIZATION, ownerA.bearer())
                        .header("Idempotency-Key", "k-in-" + lv1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("quantity", 5, "reasonCode", "SUPPLIER_IN", "note", "Nhập lô sáng"))))
                .andExpect(status().isOk());

        http.perform(post("/api/v1/merchants/{merchantId}/inventory/{lvId}/stock-out", merchantA, lv1)
                        .header(HttpHeaders.AUTHORIZATION, managerA.bearer())
                        .header("Idempotency-Key", "k-out-" + lv1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("quantity", 2, "reasonCode", "DAMAGED", "note", "Hỏng bao bì"))))
                .andExpect(status().isOk());

        http.perform(post("/api/v1/merchants/{merchantId}/inventory/{lvId}/set-stock", merchantA, lv2)
                        .header(HttpHeaders.AUTHORIZATION, ownerA.bearer())
                        .header("Idempotency-Key", "k-set-" + lv2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("stockOnHand", 25, "reasonCode", "COUNT_ADJUST", "note", "Kiểm kê kho Q9"))))
                .andExpect(status().isOk());

        // Flush JPA persistence context so native JDBC movement queries see uncommitted test writes.
        em.flush();

        // OWNER sees all 3 movements across loc1 and loc2
        http.perform(get("/api/v1/merchants/{merchantId}/inventory/movements", merchantA)
                        .header(HttpHeaders.AUTHORIZATION, ownerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.restrictedByAssignedLocations").value(false))
                .andExpect(jsonPath("$.items", hasSize(3)));

        // MANAGER filters by STOCK_IN
        http.perform(get("/api/v1/merchants/{merchantId}/inventory/movements?movementType=STOCK_IN", merchantA)
                        .header(HttpHeaders.AUTHORIZATION, managerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].itemName").value("Gạo ST25"))
                .andExpect(jsonPath("$.items[0].note").value("Nhập lô sáng"))
                .andExpect(jsonPath("$.items[0].actorDisplayName").value("Chủ Shop A"));

        // STAFF assigned to loc1 only sees the 2 movements on loc1, NOT loc2
        http.perform(get("/api/v1/merchants/{merchantId}/inventory/movements", merchantA)
                        .header(HttpHeaders.AUTHORIZATION, staffA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restrictedByAssignedLocations").value(true))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].locationId").value(loc1.toString()))
                .andExpect(jsonPath("$.items[1].locationId").value(loc1.toString()));

        // STAFF probing unassigned loc2 fails closed with 404
        http.perform(get("/api/v1/merchants/{merchantId}/inventory/movements?locationId={locId}", merchantA, loc2)
                        .header(HttpHeaders.AUTHORIZATION, staffA.bearer()))
                .andExpect(status().isNotFound());

        // Foreign user cannot access merchantA movements
        http.perform(get("/api/v1/merchants/{merchantId}/inventory/movements", merchantA)
                        .header(HttpHeaders.AUTHORIZATION, outsider.bearer()))
                .andExpect(status().isNotFound());
    }

    @Autowired vn.covie.shared.idempotency.IdempotencyHasher hasher;

    @Test
    void absoluteStockChecksLockedVersionAndReplaysCompletedKeyBeforeCheckingCurrentVersion() throws Exception {
        Actor owner=createUser("Inventory version owner");
        UUID merchant=createMerchant(owner.id(),"Version shop");
        UUID location=createLocation(merchant,createArea(),"Version branch");
        UUID lv=createTrackedOffer(merchant,location,"Version product");
        String firstKey="expected-stock-"+lv;
        String firstBody=json.writeValueAsString(Map.of("stockOnHand",24,"reasonCode","MANUAL_ADJUSTMENT","expectedVersion",0));
        String path="/api/v1/merchants/{merchantId}/inventory/{lvId}/set-stock";
        http.perform(post(path,merchant,lv).header(HttpHeaders.AUTHORIZATION,owner.bearer())
                .header("Idempotency-Key",firstKey).contentType(MediaType.APPLICATION_JSON).content(firstBody))
                .andExpect(status().isOk()).andExpect(jsonPath("$.stockOnHand").value(24)).andExpect(jsonPath("$.version").value(1));

        http.perform(post("/api/v1/merchants/{merchantId}/inventory/{lvId}/stock-in",merchant,lv)
                .header(HttpHeaders.AUTHORIZATION,owner.bearer()).header("Idempotency-Key","stock-next-"+lv)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("quantity",5,"reasonCode","MANUAL_ADJUSTMENT"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.stockOnHand").value(29)).andExpect(jsonPath("$.version").value(2));

        // Replay is the first operation's stored result, not a second adjustment.
        http.perform(post(path,merchant,lv).header(HttpHeaders.AUTHORIZATION,owner.bearer())
                .header("Idempotency-Key",firstKey).contentType(MediaType.APPLICATION_JSON).content(firstBody))
                .andExpect(status().isOk()).andExpect(jsonPath("$.stockOnHand").value(24)).andExpect(jsonPath("$.version").value(1));
        em.flush();
        org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject("select stock_on_hand from inventory_balances where location_variant_id=?",Long.class,lv)).isEqualTo(29L);

        String outdated=json.writeValueAsString(Map.of("stockOnHand",30,"reasonCode","MANUAL_ADJUSTMENT","expectedVersion",1));
        http.perform(post(path,merchant,lv).header(HttpHeaders.AUTHORIZATION,owner.bearer())
                .header("Idempotency-Key","stale-"+lv).contentType(MediaType.APPLICATION_JSON).content(outdated))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("RESOURCE_VERSION_CONFLICT"));
        org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject("select stock_on_hand from inventory_balances where location_variant_id=?",Long.class,lv)).isEqualTo(29L);
        org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject("select count(*) from inventory_movements where location_variant_id=?",Integer.class,lv)).isEqualTo(2);
    }

    private record LegacySetStockRequest(long stockOnHand,String reasonCode,String note) {}
    @Test
    void omittingVersionPreservesOldIdempotencyPayloadHash() {
        var old=new LegacySetStockRequest(24,"MANUAL_ADJUSTMENT",null);
        var current=new vn.covie.inventory.api.dto.SetStockRequest(24,"MANUAL_ADJUSTMENT",null);
        var versioned=new vn.covie.inventory.api.dto.SetStockRequest(24,"MANUAL_ADJUSTMENT",null,0L);
        org.assertj.core.api.Assertions.assertThat(hasher.sha256(current)).isEqualTo(hasher.sha256(old));
        org.assertj.core.api.Assertions.assertThat(hasher.sha256(versioned)).isNotEqualTo(hasher.sha256(old));
    }
}
