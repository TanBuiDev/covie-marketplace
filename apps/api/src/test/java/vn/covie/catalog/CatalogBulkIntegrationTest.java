package vn.covie.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.covie.auth.application.InitialSessionIssuer;
import vn.covie.auth.model.DeviceMetadata;
import vn.covie.shared.time.AppClock;
import vn.covie.support.PostgresIntegrationTest;
import vn.covie.users.model.UserEntity;
import vn.covie.users.persistence.UserRepository;

@AutoConfigureMockMvc
@SpringBootTest
class CatalogBulkIntegrationTest extends PostgresIntegrationTest {

    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired InitialSessionIssuer issuer;
    @Autowired AppClock clock;
    @Autowired PlatformTransactionManager txManager;

    private final List<UUID> createdUserIds = new ArrayList<>();
    private final List<UUID> createdMerchantIds = new ArrayList<>();
    private final List<UUID> createdCategoryIds = new ArrayList<>();
    private final List<UUID> createdAreaIds = new ArrayList<>();

    private record Actor(UUID id, String bearer) {}

    private record Fixture(Actor owner, Actor outsider, UUID merchantId, UUID locationId, String categorySlug, UUID categoryId, UUID altCategoryId) {}

    @AfterEach
    void cleanup() {
        TransactionTemplate tx = new TransactionTemplate(txManager);
        tx.executeWithoutResult(status -> {
            for (UUID merchantId : createdMerchantIds) {
                jdbc.update("delete from outbox_events where aggregate_type = 'CATALOG_ITEM' and aggregate_id in (select id from catalog_items where merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from inventory_movements where location_variant_id in (select lv.id from location_variants lv join merchant_locations ml on ml.id = lv.merchant_location_id where ml.merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from inventory_balances where location_variant_id in (select lv.id from location_variants lv join merchant_locations ml on ml.id = lv.merchant_location_id where ml.merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from location_variants where merchant_location_id in (select id from merchant_locations where merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from variants where catalog_item_id in (select id from catalog_items where merchant_profile_id = ?)", merchantId);
                jdbc.update("delete from catalog_items where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from merchant_memberships where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from merchant_locations where merchant_profile_id = ?", merchantId);
                jdbc.update("delete from merchant_profiles where id = ?", merchantId);
            }
            for (UUID userId : createdUserIds) {
                jdbc.update("delete from idempotency_records where actor_id = ?", userId);
                jdbc.update("delete from auth_refresh_tokens where session_id in (select id from auth_sessions where user_id = ?)", userId);
                jdbc.update("delete from auth_sessions where user_id = ?", userId);
                jdbc.update("delete from users where id = ?", userId);
            }
            for (UUID catId : createdCategoryIds) {
                jdbc.update("delete from categories where id = ?", catId);
            }
            for (UUID areaId : createdAreaIds) {
                jdbc.update("delete from location_areas where id = ?", areaId);
            }
        });
        createdMerchantIds.clear();
        createdUserIds.clear();
        createdCategoryIds.clear();
        createdAreaIds.clear();
    }

    private Fixture createFixture() {
        TransactionTemplate tx = new TransactionTemplate(txManager);
        return tx.execute(status -> {
            Timestamp now = Timestamp.from(clock.now());
            UUID ownerId = UUID.randomUUID();
            UUID outsiderId = UUID.randomUUID();
            users.saveAndFlush(UserEntity.active(ownerId, "Seller Bulk", clock.now()));
            users.saveAndFlush(UserEntity.active(outsiderId, "Outsider", clock.now()));
            createdUserIds.add(ownerId);
            createdUserIds.add(outsiderId);

            String ownerBearer = "Bearer " + issuer.issue(ownerId, new DeviceMetadata("Test", "Owner")).accessToken().value();
            String outsiderBearer = "Bearer " + issuer.issue(outsiderId, new DeviceMetadata("Test", "Out")).accessToken().value();

            UUID areaId = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO location_areas (id, area_type, name, slug, status, sort_order, created_at, updated_at, version)
                    VALUES (?, 'DISTRICT', 'Binh Thanh', ?, 'ACTIVE', 0, ?, ?, 0)
                    """, areaId, "area-bt-" + areaId, now, now);
            createdAreaIds.add(areaId);

            UUID merchantId = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO merchant_profiles (id, name, slug, merchant_status, moderation_status, created_at, updated_at, version)
                    VALUES (?, 'Shop Bulk Test', ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                    """, merchantId, "shop-bulk-" + merchantId, now, now);
            jdbc.update("""
                    INSERT INTO merchant_memberships (id, merchant_profile_id, user_id, role, membership_status, joined_at, created_at, version)
                    VALUES (?, ?, ?, 'OWNER', 'ACTIVE', ?, ?, 0)
                    """, UUID.randomUUID(), merchantId, ownerId, now, now);
            createdMerchantIds.add(merchantId);

            UUID locationId = UUID.randomUUID();
            jdbc.update("""
                    INSERT INTO merchant_locations (
                      id, merchant_profile_id, name, address_text, location_area_id,
                      geo_point, pin_source, timezone, location_status,
                      pickup_enabled, seller_delivery_enabled, service_enabled,
                      currency_code, created_at, updated_at, version
                    ) VALUES (
                      ?, ?, 'Kho Trung Tam', '12 Phan Van Tri', ?,
                      ST_SetSRID(ST_MakePoint(106.7, 10.8), 4326)::geography, 'USER_ADJUSTED', 'Asia/Ho_Chi_Minh', 'ACTIVE',
                      true, true, false, 'VND', ?, ?, 0
                    )
                    """, locationId, merchantId, areaId, now, now);

            UUID catId = UUID.randomUUID();
            String catSlug = "bulk-cat-" + catId.toString().substring(0, 8);
            jdbc.update("""
                    INSERT INTO categories (id, name, slug, catalog_type, status, sort_order, version)
                    VALUES (?, 'Rau sạch', ?, 'PRODUCT', 'ACTIVE', 0, 0)
                    """, catId, catSlug);
            createdCategoryIds.add(catId);

            UUID altCatId = UUID.randomUUID();
            String altSlug = "bulk-alt-" + altCatId.toString().substring(0, 8);
            jdbc.update("""
                    INSERT INTO categories (id, name, slug, catalog_type, status, sort_order, version)
                    VALUES (?, 'Trái cây', ?, 'PRODUCT', 'ACTIVE', 1, 0)
                    """, altCatId, altSlug);
            createdCategoryIds.add(altCatId);

            return new Fixture(
                    new Actor(ownerId, ownerBearer),
                    new Actor(outsiderId, outsiderBearer),
                    merchantId,
                    locationId,
                    catSlug,
                    catId,
                    altCatId
            );
        });
    }

    @Test
    void enforcesCsvLimitsFormulaGuardZeroMutationPreviewAtomicConfirmAndBulkEdit() throws Exception {
        Fixture f = createFixture();

        // 1. Download template
        http.perform(get("/api/v1/merchants/{m}/catalog-items/import/template", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer()))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_TYPE, containsString("text/csv")))
                .andExpect(content().string(containsString("name,type,listing_kind,category_slug,description,location_id,price_vnd,inventory_mode")));

        // 2. Reject > 1 MiB CSV payload cleanly (422)
        String header = "name,type,listing_kind,category_slug,description,location_id,price_vnd,inventory_mode\n";
        String giantCsv = header + "X".repeat(1_050_000);
        http.perform(post("/api/v1/merchants/{m}/catalog-items/import/preview", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("csvContent", giantCsv))))
                .andExpect(status().isUnprocessableEntity());

        // 3. Reject > 500 data rows cleanly (422)
        StringBuilder tooManyRows = new StringBuilder(header);
        for (int i = 1; i <= 501; i++) {
            tooManyRows.append("SP ").append(i).append(",PRODUCT,STANDARD,").append(f.categorySlug())
                    .append(",Mo ta,").append(f.locationId()).append(",20000,TRACKED\n");
        }
        http.perform(post("/api/v1/merchants/{m}/catalog-items/import/preview", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("csvContent", tooManyRows.toString()))))
                .andExpect(status().isUnprocessableEntity());

        // 4. Preview with mix of valid rows + formula injection row -> zero DB mutations
        String mixedCsv = header
                + "Cà chua bi 500g,PRODUCT,STANDARD," + f.categorySlug() + ",Tươi ngon," + f.locationId() + ",28000,TRACKED\n"
                + "=CMD('calc'),PRODUCT,STANDARD," + f.categorySlug() + ",Formula," + f.locationId() + ",15000,TRACKED\n"
                + "Bơ sáp Đắk Lắk,PRODUCT,STANDARD," + f.categorySlug() + ",Loại 1," + f.locationId() + ",65000,UNTRACKED\n"
                + "Kệ hỏng,PRODUCT,RESALE,slug-khong-ton-tai,Mo ta," + f.locationId() + ",50000,TRACKED\n";

        http.perform(post("/api/v1/merchants/{m}/catalog-items/import/preview", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("csvContent", mixedCsv))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(4))
                .andExpect(jsonPath("$.validRows").value(2))
                .andExpect(jsonPath("$.invalidRows").value(2))
                .andExpect(jsonPath("$.rows[1].valid").value(false))
                .andExpect(jsonPath("$.rows[1].error", containsString("công thức")));

        Long countAfterPreview = jdbc.queryForObject(
                "select count(*) from catalog_items where merchant_profile_id = ?",
                Long.class,
                f.merchantId()
        );
        assertThat(countAfterPreview).isZero();

        // 5. Confirm import: commits the 2 valid rows atomically while 2 invalid rows fail individually
        MvcResult confirmRes = http.perform(post("/api/v1/merchants/{m}/catalog-items/import/confirm", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("csvContent", mixedCsv))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(4))
                .andExpect(jsonPath("$.createdCount").value(2))
                .andExpect(jsonPath("$.failedCount").value(2))
                .andReturn();

        JsonNode confirmNode = json.readTree(confirmRes.getResponse().getContentAsString());
        UUID item1 = UUID.fromString(confirmNode.at("/rowResults/0/createdItemId").asText());
        UUID item2 = UUID.fromString(confirmNode.at("/rowResults/2/createdItemId").asText());

        // 6. Bulk edit > 100 IDs rejected with 422
        List<UUID> tooManyIds = new ArrayList<>();
        for (int i = 0; i < 101; i++) tooManyIds.add(UUID.randomUUID());
        http.perform(post("/api/v1/merchants/{m}/catalog-items/bulk-edit", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("itemIds", tooManyIds, "action", "PAUSE"))))
                .andExpect(status().isUnprocessableEntity());

        // 7. Bulk edit category + ACTIVATE (DRAFT -> publish) + PAUSE -> ARCHIVE
        http.perform(post("/api/v1/merchants/{m}/catalog-items/bulk-edit", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "itemIds", List.of(item1, item2),
                                "categoryId", f.altCategoryId(),
                                "action", "ACTIVATE"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeededCount").value(2))
                .andExpect(jsonPath("$.failedCount").value(0));

        http.perform(post("/api/v1/merchants/{m}/catalog-items/bulk-edit", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.owner().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "itemIds", List.of(item1),
                                "action", "PAUSE"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.succeededCount").value(1));

        String status1 = jdbc.queryForObject("select listing_status from catalog_items where id = ?", String.class, item1);
        UUID updatedCat1 = jdbc.queryForObject("select primary_category_id from catalog_items where id = ?", UUID.class, item1);
        assertThat(status1).isEqualTo("PAUSED");
        assertThat(updatedCat1).isEqualTo(f.altCategoryId());

        // 8. Cross-merchant outsider fails closed with 404
        http.perform(post("/api/v1/merchants/{m}/catalog-items/bulk-edit", f.merchantId())
                        .header(HttpHeaders.AUTHORIZATION, f.outsider().bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("itemIds", List.of(item1), "action", "ARCHIVE"))))
                .andExpect(status().isNotFound());
    }
}
