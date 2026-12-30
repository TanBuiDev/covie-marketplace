package vn.covie.engagement;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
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
class BuyerEngagementIntegrationTest extends PostgresIntegrationTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired jakarta.persistence.EntityManager entityManager;
    @Autowired UserRepository users;
    @Autowired InitialSessionIssuer issuer;
    @Autowired AppClock clock;

    @Test
    void nearbySearchHandlesVietnameseAndExcludesPickupFromDelivery() throws Exception {
        UUID shop=createMerchant("Chợ Vườn"), branch=createLocation(shop), category=createCategory();
        createItem(shop, branch, category, "Đậu xanh", "ACTIVE", 25000);
        createItem(shop, branch, category, "Đậu đỏ", "DRAFT", 22000);
        // Checkout acceptance commits other test shops around 10.8/106.7. Keep the
        // radius intentionally isolated without deleting unrelated fixtures or weakening assertions.
        jdbc.update("update merchant_locations set geo_point=ST_SetSRID(ST_MakePoint(107.375,11.235),4326)::geography where id=?",branch);
        String url="/api/v1/catalog/nearby?lat=11.235&lng=107.375&radiusMeters=300";
        http.perform(get(url).param("q","dau xanh")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Đậu xanh")).andExpect(jsonPath("$[0].meters").value(0))
                .andExpect(jsonPath("$[0].suggestion").value(false));
        http.perform(get(url).param("q","dau xah")).andExpect(jsonPath("$[0].suggestion").value(true));
        http.perform(get(url).param("q","cho vuon")).andExpect(jsonPath("$[0].kind").value("SHOP"));
        http.perform(get(url).param("delivery","true")).andExpect(jsonPath("$.length()").value(0));
        http.perform(get(url).param("openNow","true")).andExpect(jsonPath("$.length()").value(0));
        jdbc.update("""
                insert into merchant_location_hours(id,merchant_location_id,day_of_week,operation_type,open_time,close_time)
                select gen_random_uuid(),?,d,'SHOP','00:00'::time,'24:00'::time from generate_series(1,7) d
                """, branch);
        jdbc.update("""
                insert into delivery_coverages(id,merchant_location_id,coverage_type,radius_enabled,radius_meters,
                    coverage_status,created_at,updated_at) values (?,?,'PRODUCT_DELIVERY',true,500,'ACTIVE',now(),now())
                """, UUID.randomUUID(), branch);
        // Coverage alone is not enough to deliver: checkout needs an active fee policy.
        http.perform(get(url).param("delivery","true")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        jdbc.update("""
                insert into shipping_policies(id,merchant_location_id,mode,base_fee,currency_code,
                    policy_status,created_at,updated_at) values (?,?,'FIXED',25000,'VND','ACTIVE',now(),now())
                """, UUID.randomUUID(), branch);
        http.perform(get(url).param("openNow","true").param("delivery","true"))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].open").value(true)).andExpect(jsonPath("$[0].delivers").value(true));
        http.perform(get("/api/v1/catalog/nearby?lat=11.245&lng=107.375&radiusMeters=3000&delivery=true"))
                .andExpect(jsonPath("$.length()").value(0));
        http.perform(get(url).param("addressId",UUID.randomUUID().toString())).andExpect(status().isUnprocessableEntity());
        http.perform(get("/api/v1/catalog/nearby?lat=11.335&lng=107.375&radiusMeters=300"))
                .andExpect(jsonPath("$.length()").value(0));
    }
    @Test
    void nearbyAndFavoritesUseBuyableOfferPriceAndKeepOutOfStockResultsVisible() throws Exception {
        Actor buyer=createUser("Availability Test");
        UUID shop=createMerchant("Availability shop"), near=createLocation(shop), category=createCategory();
        UUID item=createItem(shop, near, category, "Availability test item", "ACTIVE", 25000);
        UUID baseVariant=jdbc.queryForObject("select id from variants where catalog_item_id=?",UUID.class,item);
        UUID cheapVariant=UUID.randomUUID(), cheapOffer=UUID.randomUUID();
        jdbc.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,sort_order,created_at,updated_at,version) values (?,?,'Cheap',false,'ACTIVE',1,now(),now(),0)",cheapVariant,item);
        jdbc.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,5000,'VND',true,'TRACKED',now(),now(),0)",cheapOffer,near,cheapVariant);
        jdbc.update("insert into inventory_balances(location_variant_id,stock_on_hand,reserved_quantity,updated_at,version) values (?,4,4,now(),0)",cheapOffer);
        String url="/api/v1/catalog/nearby?lat=10.8&lng=106.7&radiusMeters=300";
        http.perform(get(url).param("q","Availability test item")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(item.toString()))
                .andExpect(jsonPath("$[0].price").value(25000)).andExpect(jsonPath("$[0].inStock").value(true));
        http.perform(put("/api/v1/me/favorites/items/{id}",item).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/me/favorites/items").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$.items[0].priceFromVnd").value(25000))
                .andExpect(jsonPath("$.items[0].available").value(true))
                .andExpect(jsonPath("$.items[0].variantId").value(baseVariant.toString()))
                .andExpect(jsonPath("$.items[0].locationId").value(near.toString()));
        http.perform(put("/api/v1/me/follows/merchants/{id}",shop).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/me/shopping/feed").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].priceFrom.amount").value(25000))
                .andExpect(jsonPath("$[0].variantId").value(baseVariant.toString()))
                .andExpect(jsonPath("$[0].locationId").value(near.toString()));
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].price").value(25000))
                .andExpect(jsonPath("$[0].variantId").value(baseVariant.toString()))
                .andExpect(jsonPath("$[0].locationId").value(near.toString()));

        jdbc.update("update location_variants set inventory_mode='TRACKED' where variant_id=?",baseVariant);
        UUID far=createLocation(shop);
        jdbc.update("update merchant_locations set geo_point=ST_SetSRID(ST_MakePoint(106.701, 10.801),4326)::geography where id=?",far);
        jdbc.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,40000,'VND',true,'UNTRACKED',now(),now(),0)",UUID.randomUUID(),far,baseVariant);
        http.perform(get(url).param("q","Availability test item")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].branchId").value(far.toString()))
                .andExpect(jsonPath("$[0].price").value(40000)).andExpect(jsonPath("$[0].inStock").value(true));

        http.perform(get("/api/v1/me/shopping/feed").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].priceFrom.amount").value(40000))
                .andExpect(jsonPath("$[0].variantId").value(baseVariant.toString()))
                .andExpect(jsonPath("$[0].locationId").value(far.toString()));
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].price").value(40000))
                .andExpect(jsonPath("$[0].locationId").value(far.toString()));
        jdbc.update("update location_variants set is_available=false where merchant_location_id=?",far);
        http.perform(get(url).param("q","Availability test item")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].branchId").value(near.toString()))
                .andExpect(jsonPath("$[0].price").value(5000)).andExpect(jsonPath("$[0].inStock").value(false));
        http.perform(get("/api/v1/me/favorites/items").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$.items[0].priceFromVnd").value(5000))
                .andExpect(jsonPath("$.items[0].available").value(false))
                .andExpect(jsonPath("$.items[0].variantId").value(cheapVariant.toString()))
                .andExpect(jsonPath("$.items[0].locationId").value(near.toString()));
        http.perform(get("/api/v1/me/shopping/feed").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].priceFrom.amount").value(5000))
                .andExpect(jsonPath("$[0].inStock").value(false))
                .andExpect(jsonPath("$[0].variantId").value(cheapVariant.toString()))
                .andExpect(jsonPath("$[0].locationId").value(near.toString()));
        jdbc.update("update location_variants set is_available=false where merchant_location_id=?",near);
        http.perform(get("/api/v1/me/favorites/items").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$.items[0].available").value(false))
                .andExpect(jsonPath("$.items[0].variantId").doesNotExist())
                .andExpect(jsonPath("$.items[0].locationId").doesNotExist());
    }

    @Autowired vn.covie.engagement.api.ShoppingController shopping;

    @Test
    void actualServiceNullInventoryModeIsAvailableOnlyAtServiceEnabledBranchAcrossPublicAndSavedViews() throws Exception {
        Actor buyer = createUser("Service Availability Test");
        UUID shop = createMerchant("Service availability shop"), branch = createLocation(shop), category = createCategory();
        UUID item = createItem(shop, branch, category, "Service availability fixture", "ACTIVE", 150_000);
        // Match persisted production services: there is no inventory mode or inventory balance.
        jdbc.update("update categories set catalog_type='SERVICE' where id=?", category);
        jdbc.update("update catalog_items set item_type='SERVICE' where id=?", item);
        jdbc.update("update location_variants set inventory_mode=null where merchant_location_id=?", branch);
        jdbc.update("update merchant_locations set service_enabled=true, pickup_enabled=false, seller_delivery_enabled=false where id=?", branch);
        String nearby = "/api/v1/catalog/nearby?lat=10.8&lng=106.7&radiusMeters=300";
        http.perform(get("/api/v1/catalog/items/{itemId}", item).param("locationId",branch.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.type").value("SERVICE"))
                .andExpect(jsonPath("$.variants[0].offer.available").value(true))
                .andExpect(jsonPath("$.variants[0].offer.stockQuantity").doesNotExist());
        http.perform(get("/api/v1/catalog/merchants/{merchantId}/items",shop))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page.items[0].inStock").value(true));
        http.perform(get(nearby).param("q","Service availability fixture"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inStock").value(true));
        http.perform(put("/api/v1/me/favorites/items/{id}",item).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        http.perform(put("/api/v1/me/follows/merchants/{id}",shop).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/me/favorites/items").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].available").value(true));
        http.perform(get("/api/v1/me/shopping/feed").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inStock").value(true));
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inStock").value(true));

        jdbc.update("update merchant_locations set service_enabled=false where id=?", branch);
        // The test uses one transaction for many HTTP calls; preserve pending authentication/session writes before detaching.
        entityManager.flush();
        entityManager.clear();
        http.perform(get("/api/v1/catalog/items/{itemId}", item).param("locationId",branch.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.variants[0].offer.available").value(false));
        http.perform(get("/api/v1/catalog/merchants/{merchantId}/items",shop))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page.items[0].inStock").value(false));
        http.perform(get(nearby).param("q","Service availability fixture"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inStock").value(false));
        http.perform(get("/api/v1/me/favorites/items").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].available").value(false));
        http.perform(get("/api/v1/me/shopping/feed").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inStock").value(false));
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inStock").value(false));
    }

    @Test
    void shoppingFeedFiltersDraftsAndWatchesArePrivate() throws Exception {
        Actor buyer = createUser("Watch A");
        Actor other = createUser("Watch B");
        UUID shop = createMerchant("Market"), branch = createLocation(shop), category = createCategory();
        UUID id = createItem(shop, branch, category, "Gao", "ACTIVE", 25000);
        createItem(shop, branch, category, "Cam", "ACTIVE", 21000);
        createItem(shop, branch, category, "Nhap", "DRAFT", 5000);
        http.perform(get("/api/v1/catalog/items/{id}/suggestions", id))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].reason").value("SHOP"));
        http.perform(put("/api/v1/me/follows/merchants/{id}", shop).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/me/shopping/feed").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$.length()").value(2));
        http.perform(put("/api/v1/me/favorites/items/{id}", id).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        jdbc.update("update location_variants set is_available=false where merchant_location_id=?", branch);
        shopping.observeFavorites();
        jdbc.update("update location_variants set is_available=true, price=22000 where merchant_location_id=?", branch);
        shopping.observeFavorites();
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].previousPrice").value(25000))
                .andExpect(jsonPath("$[0].price").value(22000))
                .andExpect(jsonPath("$[0].restockedAt").exists()).andExpect(jsonPath("$[0].unread").value(true));
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,other.bearer()))
                .andExpect(jsonPath("$.length()").value(0));
        http.perform(post("/api/v1/me/shopping/watches/{id}/read",id).header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(status().isOk());
        http.perform(get("/api/v1/me/shopping/watches").header(HttpHeaders.AUTHORIZATION,buyer.bearer()))
                .andExpect(jsonPath("$[0].unread").value(false));
    }

    private record Actor(UUID id, String bearer) {}

    private Actor createUser(String name) {
        UUID id = UUID.randomUUID();
        users.saveAndFlush(UserEntity.active(id, name, clock.now()));
        String token = "Bearer " + issuer.issue(id, new DeviceMetadata("Test", name)).accessToken().value();
        return new Actor(id, token);
    }

    private UUID createCategory() {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO categories (id, name, slug, catalog_type, status, sort_order, version)
                VALUES (?, ?, ?, 'PRODUCT', 'ACTIVE', 0, 0)
                """, id, "Cat " + id.toString().substring(0, 6), "cat-" + id);
        return id;
    }

    private UUID createMerchant(String name) {
        UUID id = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO merchant_profiles (id, name, slug, merchant_status, moderation_status, created_at, updated_at, version)
                VALUES (?, ?, ?, 'ACTIVE', 'APPROVED', ?, ?, 0)
                """, id, name, "merchant-" + id, now, now);
        return id;
    }

    private UUID createLocation(UUID merchantId) {
        UUID areaId = UUID.randomUUID();
        UUID locId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO location_areas (id, area_type, name, slug, status, sort_order, created_at, updated_at, version)
                VALUES (?, 'DISTRICT', 'Quan 1', ?, 'ACTIVE', 0, ?, ?, 0)
                """, areaId, "area-" + areaId, now, now);
        jdbc.update("""
                INSERT INTO merchant_locations (
                  id, merchant_profile_id, name, address_text, location_area_id,
                  geo_point, pin_source, timezone, location_status,
                  pickup_enabled, seller_delivery_enabled, service_enabled,
                  currency_code, created_at, updated_at, version
                ) VALUES (
                  ?, ?, 'Chi nhanh A', '123 Le Loi', ?,
                  ST_SetSRID(ST_MakePoint(106.7, 10.8), 4326)::geography, 'USER_ADJUSTED', 'Asia/Ho_Chi_Minh', 'ACTIVE',
                  true, true, false, 'VND', ?, ?, 0
                )
                """, locId, merchantId, areaId, now, now);
        return locId;
    }

    private UUID createItem(UUID merchantId, UUID locationId, UUID categoryId, String name, String listingStatus, long priceVnd) {
        UUID itemId = UUID.randomUUID();
        UUID variantId = UUID.randomUUID();
        UUID locVarId = UUID.randomUUID();
        Timestamp now = Timestamp.from(clock.now());
        jdbc.update("""
                INSERT INTO catalog_items (id, merchant_profile_id, item_type, listing_kind, primary_category_id, name, slug, listing_status, moderation_status, created_at, updated_at, version)
                VALUES (?, ?, 'PRODUCT', 'STANDARD', ?, ?, ?, ?, 'APPROVED', ?, ?, 0)
                """, itemId, merchantId, categoryId, name, "item-" + itemId, listingStatus, now, now);
        jdbc.update("""
                INSERT INTO variants (id, catalog_item_id, variant_name, sku, is_default, variant_status, created_at, updated_at, version)
                VALUES (?, ?, 'Mac dinh', ?, true, 'ACTIVE', ?, ?, 0)
                """, variantId, itemId, "SKU-" + variantId.toString().substring(0, 8), now, now);
        jdbc.update("""
                INSERT INTO location_variants (id, variant_id, merchant_location_id, price, currency_code, is_available, inventory_mode, created_at, updated_at, version)
                VALUES (?, ?, ?, ?, 'VND', true, 'UNTRACKED', ?, ?, 0)
                """, locVarId, variantId, locationId, priceVnd, now, now);
        return itemId;
    }

    @Test
    void favoritesSupportIdempotentCrudBoundedBatchStatusAndStrictUserIsolation() throws Exception {
        Actor buyerA = createUser("Buyer A");
        Actor buyerB = createUser("Buyer B");
        UUID categoryId = createCategory();
        UUID merchantId = createMerchant("Shop Xanh");
        UUID locId = createLocation(merchantId);
        UUID activeItem = createItem(merchantId, locId, categoryId, "Cam Sanh Tuoi", "ACTIVE", 55_000L);
        UUID draftItem = createItem(merchantId, locId, categoryId, "San Pham Nhap", "DRAFT", 10_000L);

        // Unauthenticated requests are rejected (unauth PUT without Bearer/CSRF -> 403 CSRF, unauth GET -> 401).
        http.perform(put("/api/v1/me/favorites/items/{id}", activeItem)).andExpect(status().isForbidden());
        http.perform(get("/api/v1/me/favorites/items")).andExpect(status().isUnauthorized());

        // Draft/non-public item cannot be favorited.
        http.perform(put("/api/v1/me/favorites/items/{id}", draftItem)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isNotFound());

        // Idempotent PUT twice leaves exactly one row.
        http.perform(put("/api/v1/me/favorites/items/{id}", activeItem)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favoritedItemIds[0]").value(activeItem.toString()));
        http.perform(put("/api/v1/me/favorites/items/{id}", activeItem)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk());

        Integer favCount = jdbc.queryForObject(
                "SELECT count(*) FROM buyer_product_favorites WHERE user_id = ? AND catalog_item_id = ?",
                Integer.class, buyerA.id(), activeItem);
        assertThat(favCount).isEqualTo(1);

        // Batch status returns exact hit in 1 call, and rejects >100 IDs.
        http.perform(post("/api/v1/me/favorites/items/status")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("itemIds", List.of(activeItem, UUID.randomUUID())))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.favoritedItemIds.length()").value(1))
                .andExpect(jsonPath("$.favoritedItemIds[0]").value(activeItem.toString()));

        List<UUID> tooMany = IntStream.range(0, 101).mapToObj(i -> UUID.randomUUID()).toList();
        http.perform(post("/api/v1/me/favorites/items/status")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("itemIds", tooMany))))
                .andExpect(status().isUnprocessableEntity());

        // Paginated list contains item + price + merchant.
        http.perform(get("/api/v1/me/favorites/items?page=0&size=24")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].itemId").value(activeItem.toString()))
                .andExpect(jsonPath("$.items[0].name").value("Cam Sanh Tuoi"))
                .andExpect(jsonPath("$.items[0].priceFromVnd").value(55000))
                .andExpect(jsonPath("$.items[0].merchantName").value("Shop Xanh"));

        // Buyer B has empty favorites and deleting as Buyer B does NOT affect Buyer A.
        http.perform(get("/api/v1/me/favorites/items")
                        .header(HttpHeaders.AUTHORIZATION, buyerB.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        http.perform(delete("/api/v1/me/favorites/items/{id}", activeItem)
                        .header(HttpHeaders.AUTHORIZATION, buyerB.bearer()))
                .andExpect(status().isNoContent());

        // Buyer A still has it, then removes idempotently.
        http.perform(get("/api/v1/me/favorites/items")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        http.perform(delete("/api/v1/me/favorites/items/{id}", activeItem)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isNoContent());
        http.perform(delete("/api/v1/me/favorites/items/{id}", activeItem)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isNoContent());
        http.perform(get("/api/v1/me/favorites/items")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void storeFollowsMaintainRealFollowerCountsAndPublicSummaryIsolation() throws Exception {
        Actor buyerA = createUser("Follower A");
        Actor buyerB = createUser("Follower B");
        UUID merchantId = createMerchant("Cua Hang Mau");
        createLocation(merchantId);

        // Unauthenticated follow writes rejected & GET follows 401; public summary shows 0 & following=false.
        http.perform(put("/api/v1/me/follows/merchants/{id}", merchantId)).andExpect(status().isForbidden());
        http.perform(get("/api/v1/me/follows/merchants")).andExpect(status().isUnauthorized());
        http.perform(get("/api/v1/catalog/merchants/{id}/follow-summary", merchantId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(0))
                .andExpect(jsonPath("$.following").value(false));

        // Buyer A follows twice (idempotent), Buyer B follows once -> real count = 2.
        http.perform(put("/api/v1/me/follows/merchants/{id}", merchantId)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(1))
                .andExpect(jsonPath("$.following").value(true));
        http.perform(put("/api/v1/me/follows/merchants/{id}", merchantId)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(1));
        http.perform(put("/api/v1/me/follows/merchants/{id}", merchantId)
                        .header(HttpHeaders.AUTHORIZATION, buyerB.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(2))
                .andExpect(jsonPath("$.following").value(true));

        // Batch status rejects >100 IDs.
        List<UUID> tooMany = IntStream.range(0, 101).mapToObj(i -> UUID.randomUUID()).toList();
        http.perform(post("/api/v1/me/follows/merchants/status")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("merchantIds", tooMany))))
                .andExpect(status().isUnprocessableEntity());

        // List follows shows real followerCount=2 and locationCount=1.
        http.perform(get("/api/v1/me/follows/merchants")
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].merchantId").value(merchantId.toString()))
                .andExpect(jsonPath("$.items[0].followerCount").value(2))
                .andExpect(jsonPath("$.items[0].activeLocationsCount").value(1));

        // Buyer A unfollows -> public summary reflects count=1 and following=false for A, true for B.
        http.perform(delete("/api/v1/me/follows/merchants/{id}", merchantId)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isNoContent());

        http.perform(get("/api/v1/catalog/merchants/{id}/follow-summary", merchantId)
                        .header(HttpHeaders.AUTHORIZATION, buyerA.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(1))
                .andExpect(jsonPath("$.following").value(false));

        http.perform(get("/api/v1/catalog/merchants/{id}/follow-summary", merchantId)
                        .header(HttpHeaders.AUTHORIZATION, buyerB.bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(1))
                .andExpect(jsonPath("$.following").value(true));
    }
}
