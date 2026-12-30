package vn.covie.catalog.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.catalog.api.dto.discovery.CatalogDiscoveryQuery;
import vn.covie.catalog.api.dto.discovery.CatalogCursor;
import vn.covie.catalog.api.dto.discovery.CatalogSort;
import vn.covie.catalog.model.CatalogItemEntity;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.CategoryCatalogType;
import vn.covie.catalog.model.CategoryEntity;
import vn.covie.catalog.model.CategoryStatus;
import vn.covie.catalog.model.InventoryMode;
import vn.covie.catalog.model.ListingKind;
import vn.covie.catalog.model.LocationVariantEntity;
import vn.covie.catalog.model.VariantEntity;
import vn.covie.catalog.persistence.CatalogDiscoveryRepository.Row;
import vn.covie.catalog.application.CatalogSearchDocumentService;
import vn.covie.location.application.GeoPointFactory;
import vn.covie.location.application.LocationContext;
import vn.covie.location.application.LocationResolutionSource;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantLocationHourEntity;
import vn.covie.merchants.model.MerchantLocationHourExceptionEntity;
import vn.covie.merchants.model.MerchantProfileEntity;
import vn.covie.merchants.model.OperationType;
import vn.covie.merchants.persistence.MerchantLocationHourExceptionRepository;
import vn.covie.merchants.persistence.MerchantLocationHourRepository;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.persistence.MerchantProfileRepository;
import vn.covie.support.PostgresIntegrationTest;

class CatalogDiscoveryRepositoryIntegrationTest extends PostgresIntegrationTest {
    private static final Instant NOW = Instant.parse("2026-01-01T10:00:00Z");

    @Autowired CatalogDiscoveryRepository discovery;
    @Autowired PublicMerchantCatalogRepository merchantCatalog;
    @Autowired MerchantProfileRepository merchants;
    @Autowired MerchantLocationRepository locations;
    @Autowired CategoryRepository categories;
    @Autowired CatalogItemRepository items;
    @Autowired VariantRepository variants;
    @Autowired LocationVariantRepository offers;
    @Autowired CatalogSearchDocumentService searchDocuments;
    @Autowired JdbcTemplate jdbc;
    @Autowired MerchantLocationHourRepository locationHours;
    @Autowired MerchantLocationHourExceptionRepository exceptions;

    @Test
    void canServeRequiresDeliveryPolicyWhenPickupIsDisabled() {
        Fixture f=fixture();
        jdbc.update("update merchant_locations set pickup_enabled=false,seller_delivery_enabled=true where id=?", f.nearLocationId());
        jdbc.update("insert into delivery_coverages(id,merchant_location_id,coverage_type,radius_enabled,radius_meters,area_enabled,coverage_status,created_at,updated_at) values (?,?,'PRODUCT_DELIVERY',true,5000,false,'ACTIVE',now(),now())",
                UUID.randomUUID(), f.nearLocationId());
        var canServe = new CatalogDiscoveryQuery(null,null,null,f.categoryId(),10.8,106.7,null,
                5000,false,false,null,null,CatalogSort.DISTANCE,20,null,true,null);
        assertThat(discovery.find(canServe,context(),null,NOW)).isEmpty();
        UUID policy=UUID.randomUUID();
        jdbc.update("insert into shipping_policies(id,merchant_location_id,mode,base_fee,currency_code,policy_status,created_at,updated_at) values (?,?,'FIXED',25000,'VND','ACTIVE',now(),now())",
                policy,f.nearLocationId());
        assertThat(discovery.find(canServe,context(),null,NOW)).extracting(Row::itemId).containsExactly(f.itemId());
        jdbc.update("update shipping_policies set policy_status='INACTIVE' where id=?",policy);
        assertThat(discovery.find(canServe,context(),null,NOW)).isEmpty();
        jdbc.update("update merchant_locations set pickup_enabled=true where id=?",f.nearLocationId());
        assertThat(discovery.find(canServe,context(),null,NOW)).extracting(Row::itemId).containsExactly(f.itemId());
    }

    @Test
    void shippingFilterResolvesOnlyLocationsWithAnActiveMatchingPolicy() {
        Fixture fixture = fixture();
        UUID farther = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(), fixture.merchantId(),
                "Free shipping", "Far", 10.807, 106.707, NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), farther, fixture.variantId(), 1_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));
        jdbc.update("insert into shipping_policies(id,merchant_location_id,mode,base_fee,currency_code,policy_status,created_at,updated_at) "
                + "values (?,?,'FIXED',5000,'VND','ACTIVE',?,?), (?,?,'FREE',null,'VND','ACTIVE',?,?)",
                UUID.randomUUID(), fixture.nearLocationId(), java.sql.Timestamp.from(NOW), java.sql.Timestamp.from(NOW),
                UUID.randomUUID(), farther, java.sql.Timestamp.from(NOW), java.sql.Timestamp.from(NOW));
        var free = new CatalogDiscoveryQuery(null, null, null, fixture.categoryId(), 10.8, 106.7, null,
                5_000, false, false, null, null, CatalogSort.DISTANCE, 20, null, false,
                vn.covie.shipping.model.ShippingMode.FREE);
        var rows = discovery.find(free, context(), null, NOW);
        assertThat(rows).hasSize(1);
        assertThat(rows.getFirst().locationId()).isEqualTo(farther);
        assertThat(rows.getFirst().minPrice()).isEqualTo(1_000);
        jdbc.update("update shipping_policies set policy_status='INACTIVE' where merchant_location_id=?", farther);
        assertThat(discovery.find(free, context(), null, NOW)).isEmpty();
        jdbc.update("update shipping_policies set policy_status='ACTIVE',mode='NEGOTIATED' where merchant_location_id=?", farther);
        assertThat(discovery.find(free, context(), null, NOW)).isEmpty();
        assertThat(discovery.find(query(CatalogSort.DISTANCE, 5_000, fixture.categoryId()), context(), null, NOW))
                .extracting(Row::locationId).containsExactly(fixture.nearLocationId());
    }

    @Test
    void buyablePriceIgnoresFullyReservedCheapOfferAndPreservesSoldOutFallback() {
        Fixture fixture = fixture();
        UUID cheapVariant = variants.saveAndFlush(VariantEntity.create(UUID.randomUUID(), fixture.itemId(),
                null, "Cheap", false, 1, NOW)).getId();
        UUID cheapOffer = offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(),
                cheapVariant, 5_000, "VND", true, InventoryMode.TRACKED, null, NOW)).getId();
        jdbc.update("insert into inventory_balances(location_variant_id,stock_on_hand,reserved_quantity,updated_at,version) values (?,5,5,now(),0)", cheapOffer);
        var query = query(CatalogSort.PRICE_ASC, 5_000, fixture.categoryId());
        var cheapOnly = new CatalogDiscoveryQuery(null, null, null, fixture.categoryId(), 10.8, 106.7,
                null, 5_000, false, false, null, 10_000L, CatalogSort.PRICE_ASC, 20, null);

        Row available = discovery.find(query, context(), null, NOW).getFirst();
        assertThat(available.minPrice()).isEqualTo(25_000);
        assertThat(available.variantId()).isEqualTo(fixture.variantId());
        assertThat(available.inStock()).isTrue();
        assertThat(discovery.findNumbered(cheapOnly, context(), 1, NOW).totalItems()).isZero();
        assertThat(merchantCatalog.selected(fixture.merchantId(), List.of(fixture.itemId()))).singleElement()
                .satisfies(row -> {
                    assertThat(row.price()).isEqualTo(25_000);
                    assertThat(row.variantId()).isEqualTo(fixture.variantId());
                    assertThat(row.inStock()).isTrue();
                });
        assertThat(jdbc.queryForObject(vn.covie.engagement.application.ShoppingOfferSql.CTE
                + "select price from shopping_offers where id=?", Long.class, fixture.itemId())).isEqualTo(25_000);

        jdbc.update("update inventory_balances set reserved_quantity=4 where location_variant_id=?", cheapOffer);
        Row restocked = discovery.find(cheapOnly, context(), null, NOW).getFirst();
        assertThat(restocked.minPrice()).isEqualTo(5_000);
        assertThat(restocked.variantId()).isEqualTo(cheapVariant);
        assertThat(restocked.inStock()).isTrue();
        assertThat(discovery.findNumbered(cheapOnly, context(), 1, NOW).totalItems()).isEqualTo(1);

        jdbc.update("update inventory_balances set reserved_quantity=5 where location_variant_id=?", cheapOffer);
        jdbc.update("update location_variants set inventory_mode='TRACKED' where variant_id=?", fixture.variantId());
        var soldOut = discovery.findNumbered(query, context(), 1, NOW);
        assertThat(soldOut.totalItems()).isEqualTo(1);
        assertThat(soldOut.rows()).singleElement().satisfies(row -> {
            assertThat(row.minPrice()).isEqualTo(5_000);
            assertThat(row.inStock()).isFalse();
            assertThat(row.variantId()).isEqualTo(cheapVariant);
        });
        assertThat(merchantCatalog.selected(fixture.merchantId(), List.of(fixture.itemId()))).singleElement()
                .satisfies(row -> {
                    assertThat(row.price()).isEqualTo(5_000);
                    assertThat(row.inStock()).isFalse();
                });
        assertThat(jdbc.queryForObject(vn.covie.engagement.application.ShoppingOfferSql.CTE
                + "select in_stock from shopping_offers where id=?", Boolean.class, fixture.itemId())).isFalse();
    }

    @Test
    void prefersBuyableBranchWithoutEscapingRadiusOrDiscardingOutOfStockLocation() {
        Fixture fixture = fixture();
        jdbc.update("update location_variants set inventory_mode='TRACKED' where variant_id=?", fixture.variantId());
        UUID farther = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(), fixture.merchantId(),
                "Farther with stock", "Far", 10.807, 106.707, NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), farther, fixture.variantId(),
                40_000, "VND", true, InventoryMode.UNTRACKED, null, NOW));

        var nearOnly = discovery.find(query(CatalogSort.DISTANCE, 100, fixture.categoryId()), context(), null, NOW);
        assertThat(nearOnly).singleElement().satisfies(row -> {
            assertThat(row.locationId()).isEqualTo(fixture.nearLocationId());
            assertThat(row.inStock()).isFalse();
            assertThat(row.minPrice()).isEqualTo(25_000);
        });
        var bothBranches = discovery.find(query(CatalogSort.DISTANCE, 5_000, fixture.categoryId()), context(), null, NOW);
        assertThat(bothBranches).singleElement().satisfies(row -> {
            assertThat(row.locationId()).isEqualTo(farther);
            assertThat(row.minPrice()).isEqualTo(40_000);
            assertThat(row.inStock()).isTrue();
        });
    }

    @Test
    void serviceWithoutInventoryModeRequiresEnabledServiceLocationNotInventoryBalance() {
        Fixture fixture = fixture();
        UUID serviceId = activeItem(fixture.merchantId(), CatalogItemType.SERVICE, ListingKind.STANDARD,
                fixture.categoryId(), "Service");
        UUID variant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), serviceId, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), variant,
                70_000, "VND", true, null, null, NOW));
        var serviceQuery = new CatalogDiscoveryQuery(null, CatalogItemType.SERVICE, null, fixture.categoryId(),
                10.8, 106.7, null, 5_000, false, false, null, null, CatalogSort.PRICE_ASC, 20, null);
        assertThat(discovery.find(serviceQuery, context(), null, NOW)).singleElement()
                .satisfies(row -> assertThat(row.inStock()).isFalse());
        jdbc.update("update merchant_locations set service_enabled=true where id=?", fixture.nearLocationId());
        assertThat(discovery.find(serviceQuery, context(), null, NOW)).singleElement()
                .satisfies(row -> assertThat(row.inStock()).isTrue());
        assertThat(merchantCatalog.selected(fixture.merchantId(), List.of(serviceId))).singleElement()
                .satisfies(row -> assertThat(row.inStock()).isTrue());
        // A malformed product with no stock mode is not an untracked product or a service.
        jdbc.update("update location_variants set inventory_mode=null where variant_id=?", fixture.variantId());
        assertThat(discovery.find(query(CatalogSort.PRICE_ASC, 5_000, fixture.categoryId()), context(), null, NOW))
                .filteredOn(row -> row.itemId().equals(fixture.itemId())).singleElement()
                .satisfies(row -> assertThat(row.inStock()).isFalse());
        assertThat(merchantCatalog.selected(fixture.merchantId(), List.of(fixture.itemId()))).singleElement()
                .satisfies(row -> assertThat(row.inStock()).isFalse());
    }

    @Test
    void resolvesTheNearestConcreteLocationBeforePriceSorting() {
        Fixture fixture = fixture();
        UUID fartherLocation = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(), fixture.merchantId(),
                "Far but cheap", "Far", 10.807, 106.707, NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fartherLocation, fixture.variantId(), 1_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));

        Row result = discovery.find(query(CatalogSort.PRICE_ASC, 5_000, fixture.categoryId()), context(), null, NOW).getFirst();

        assertThat(result.itemId()).isEqualTo(fixture.itemId());
        assertThat(result.locationId()).isEqualTo(fixture.nearLocationId());
        assertThat(result.minPrice()).isEqualTo(25_000);
        assertThat(result.distanceMeters()).isLessThan(10);
    }

    @Test
    void excludesItemsWhoseOnlyOfferedLocationFallsOutsideTheRadius() {
        Fixture fixture = fixture();
        UUID merchantId = merchants.saveAndFlush(MerchantProfileEntity.create(UUID.randomUUID(), "Outside", "outside-" + UUID.randomUUID(), NOW)).getId();
        UUID locationId = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(), merchantId,
                "Outside", "Outside", 10.82, 106.72, NOW)).getId();
        UUID itemId = activeItem(merchantId, CatalogItemType.PRODUCT, ListingKind.STANDARD,
                fixture.categoryId(), "Outside coffee");
        UUID variantId = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), itemId, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), locationId, variantId, 20_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));

        assertThat(discovery.find(query(CatalogSort.DISTANCE, 500, fixture.categoryId()), context(), null, NOW))
                .extracting(Row::itemId)
                .contains(fixture.itemId())
                .doesNotContain(itemId);
    }

    @Test
    void returnsTheNextRelevancePageWithoutRepeatingTheCursorItem() {
        Fixture fixture = fixture();
        UUID secondItem = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.STANDARD,
                fixture.categoryId(), "Coffee beans");
        UUID secondVariant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), secondItem, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), secondVariant, 30_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));
        searchDocuments.rebuild(fixture.itemId());
        searchDocuments.rebuild(secondItem);
        CatalogDiscoveryQuery query = new CatalogDiscoveryQuery("coffee", null, null, fixture.categoryId(), 10.8, 106.7, null, 5_000,
                false, false, null, null, CatalogSort.RELEVANCE, 1, null);

        Row first = discovery.find(query, context(), null, NOW).getFirst();
        CatalogCursor cursor = new CatalogCursor(CatalogSort.RELEVANCE, first.rank(), first.distanceMeters(), null, null, first.itemId());

        assertThat(discovery.find(query, context(), cursor, NOW)).extracting(Row::itemId)
                .doesNotContain(first.itemId())
                .isNotEmpty();
    }

    @Test
    void hidesAnItemWhenItsMerchantOrOnlyActiveLocationBecomesInactive() {
        Fixture fixture = fixture();
        jdbc.update("update merchant_locations set location_status = 'PAUSED' where id = ?", fixture.nearLocationId());

        assertThat(discovery.find(query(CatalogSort.DISTANCE, 5_000), context(), null, NOW))
                .extracting(Row::itemId).doesNotContain(fixture.itemId());

        jdbc.update("update merchant_locations set location_status = 'ACTIVE' where id = ?", fixture.nearLocationId());
        jdbc.update("update merchant_profiles set merchant_status = 'PAUSED' where id = ?", fixture.merchantId());

        assertThat(discovery.find(query(CatalogSort.DISTANCE, 5_000), context(), null, NOW))
                .extracting(Row::itemId).doesNotContain(fixture.itemId());
    }

    @Test
    void filtersByTheExactMatchingCategoryWithoutAdmittingAnotherCategory() {
        Fixture fixture = fixture();
        UUID wrongCategoryItem = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.STANDARD,
                category(), "Wrong category coffee");
        UUID wrongCategoryVariant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), wrongCategoryItem,
                "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), wrongCategoryVariant, 25_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));

        assertThat(discovery.find(query(CatalogSort.DISTANCE, 5_000, fixture.categoryId()), context(), null, NOW))
                .extracting(Row::itemId).containsExactly(fixture.itemId());
    }

    @Test
    void parentCategoryIncludesNestedChildrenButNotSiblingBranchesOrHiddenChildren() {
        Fixture fixture = fixture();
        UUID parent = category(), grandparent = category(), unrelated = category();
        jdbc.update("update categories set parent_id=? where id=?", parent, fixture.categoryId());
        jdbc.update("update categories set parent_id=? where id=?", grandparent, parent);
        UUID siblingItem = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.STANDARD,
                unrelated, "Unrelated coffee");
        UUID variant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(),siblingItem,"Default",NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(),fixture.nearLocationId(),variant,
                25_000,"VND",true,InventoryMode.UNTRACKED,null,NOW));
        assertThat(discovery.find(query(CatalogSort.DISTANCE,5_000,parent),context(),null,NOW))
                .extracting(Row::itemId).containsExactly(fixture.itemId());
        assertThat(discovery.find(query(CatalogSort.DISTANCE,5_000,grandparent),context(),null,NOW))
                .extracting(Row::itemId).containsExactly(fixture.itemId());
        jdbc.update("update categories set deleted_at=? where id=?",java.sql.Timestamp.from(NOW),fixture.categoryId());
        assertThat(discovery.find(query(CatalogSort.DISTANCE,5_000,grandparent),context(),null,NOW)).isEmpty();
    }

    @Test
    void pickupFilterExcludesAnEligibleItemAtANonPickupLocation() {
        Fixture nonPickup = fixture();
        UUID pickupMerchant = merchants.saveAndFlush(MerchantProfileEntity.create(UUID.randomUUID(), "Pickup merchant",
                "pickup-" + UUID.randomUUID(), NOW)).getId();
        UUID pickupLocation = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(), pickupMerchant,
                "Pickup", "Pickup", 10.8001, 106.7001, NOW)).getId();
        jdbc.update("update merchant_locations set pickup_enabled = true where id = ?", pickupLocation);
        UUID pickupItem = activeItem(pickupMerchant, CatalogItemType.PRODUCT, ListingKind.STANDARD,
                nonPickup.categoryId(), "Pickup coffee");
        UUID pickupVariant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), pickupItem, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), pickupLocation, pickupVariant, 25_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));

        CatalogDiscoveryQuery pickupOnly = new CatalogDiscoveryQuery(null, null, null, nonPickup.categoryId(), 10.8, 106.7,
                null, 5_000, true, false, null, null, CatalogSort.DISTANCE, 20, null);
        assertThat(discovery.find(pickupOnly, context(), null, NOW)).extracting(Row::itemId).containsExactly(pickupItem);
    }

    @Test
    void typeFilterSelectsProductsAndServicesIndependentlyOfTheirPrices() {
        Fixture fixture = fixture();
        UUID serviceId = activeItem(fixture.merchantId(), CatalogItemType.SERVICE, ListingKind.STANDARD,
                fixture.categoryId(), "Expensive service coffee");
        UUID serviceVariant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), serviceId, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), serviceVariant, 99_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));

        assertThat(discovery.find(new CatalogDiscoveryQuery(null, CatalogItemType.PRODUCT, null, fixture.categoryId(),
                10.8, 106.7, null, 5_000, false, false, null, null, CatalogSort.PRICE_ASC, 20, null), context(), null, NOW))
                .extracting(Row::itemId).containsExactly(fixture.itemId());
        assertThat(discovery.find(new CatalogDiscoveryQuery(null, CatalogItemType.SERVICE, null, fixture.categoryId(),
                10.8, 106.7, null, 5_000, false, false, null, null, CatalogSort.PRICE_ASC, 20, null), context(), null, NOW))
                .extracting(Row::itemId).containsExactly(serviceId);
    }

    @Test
    void resaleFilterReturnsItsProductFixtureWithoutIncludingASameCategoryService() {
        Fixture fixture = fixture();
        UUID productResale = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.RESALE,
                fixture.categoryId(), "Product resale coffee");
        UUID productResaleVariant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), productResale, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), productResaleVariant, 45_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));
        UUID service = activeItem(fixture.merchantId(), CatalogItemType.SERVICE, ListingKind.STANDARD,
                fixture.categoryId(), "Service coffee");
        UUID serviceVariant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), service,
                "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), serviceVariant, 45_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));

        assertThat(discovery.find(new CatalogDiscoveryQuery(null, null, ListingKind.RESALE, fixture.categoryId(),
                10.8, 106.7, null, 5_000, false, false, null, null, CatalogSort.DISTANCE, 20, null), context(), null, NOW))
                .extracting(Row::itemId).containsExactly(productResale);
    }

    @Test
    void matchesAccentedSearchTermsAndHidesPausedItemsVariantsAndOffers() {
        Fixture fixture = fixture("Cà phê");
        searchDocuments.rebuild(fixture.itemId());
        CatalogDiscoveryQuery search = new CatalogDiscoveryQuery("ca phe", null, null, fixture.categoryId(), 10.8, 106.7,
                null, 5_000, false, false, null, null, CatalogSort.RELEVANCE, 20, null);
        assertThat(discovery.find(search, context(), null, NOW)).extracting(Row::itemId).contains(fixture.itemId());

        jdbc.update("update catalog_items set listing_status = 'PAUSED' where id = ?", fixture.itemId());
        assertThat(discovery.find(search, context(), null, NOW)).isEmpty();
        jdbc.update("update catalog_items set listing_status = 'ACTIVE' where id = ?", fixture.itemId());
        jdbc.update("update variants set variant_status = 'PAUSED' where id = ?", fixture.variantId());
        assertThat(discovery.find(search, context(), null, NOW)).isEmpty();
        jdbc.update("update variants set variant_status = 'ACTIVE' where id = ?", fixture.variantId());
        jdbc.update("update location_variants set is_available = false where variant_id = ?", fixture.variantId());
        assertThat(discovery.find(search, context(), null, NOW)).isEmpty();
    }

    @Test
    void keysetsEverySortAcrossAllPagesWithEveryTiedItemExactlyOnce() {
        Fixture fixture = fixture("Coffee tie alpha");
        UUID second = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.STANDARD, fixture.categoryId(), "Coffee tie bravo");
        UUID third = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.STANDARD, fixture.categoryId(), "Coffee tie charlie");
        UUID fourth = activeItem(fixture.merchantId(), CatalogItemType.PRODUCT, ListingKind.STANDARD, fixture.categoryId(), "Coffee tie delta");
        List<UUID> tiedItemIds = List.of(fixture.itemId(), second, third, fourth);
        for (UUID itemId : List.of(second, third, fourth)) {
            UUID variant = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), itemId, "Default", NOW)).getId();
            offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), fixture.nearLocationId(), variant, 25_000,
                    "VND", true, InventoryMode.UNTRACKED, null, NOW));
            searchDocuments.rebuild(itemId);
        }
        searchDocuments.rebuild(fixture.itemId());
        for (CatalogSort sort : CatalogSort.values()) {
            if (sort == vn.covie.catalog.api.dto.discovery.CatalogSort.DISCOVERY) continue; // Numbered only, tested separately.
            CatalogDiscoveryQuery query = new CatalogDiscoveryQuery(sort == CatalogSort.RELEVANCE ? "coffee" : null,
                    null, null, fixture.categoryId(), 10.8, 106.7, null, 5_000, false, false, null, null, sort, 1, null);
            List<Row> unpaginated = discovery.find(withLimit(query, 20), context(), null, NOW);
            assertThat(unpaginated).hasSize(tiedItemIds.size());
            assertTiedSortKey(sort, unpaginated);

            List<UUID> expected = new ArrayList<>(tiedItemIds);
            expected.sort(sort == CatalogSort.PRICE_DESC || sort == CatalogSort.NEWEST
                    ? Comparator.comparing(UUID::toString).reversed()
                    : Comparator.comparing(UUID::toString));
            List<UUID> actual = allPages(query);

            assertThat(actual).containsExactlyElementsOf(expected).doesNotHaveDuplicates();
        }
    }

    @Test
    void honorsWeeklyHoursAndAnExceptionDayForOpenNow() {
        Fixture fixture = fixture();
        locationHours.saveAndFlush(MerchantLocationHourEntity.open(UUID.randomUUID(), fixture.nearLocationId(), 4,
                OperationType.SHOP, LocalTime.of(9, 0), LocalTime.of(18, 0), 0));
        CatalogDiscoveryQuery openNow = new CatalogDiscoveryQuery(null, null, null, fixture.categoryId(), 10.8, 106.7,
                null, 5_000, false, true, null, null, CatalogSort.DISTANCE, 20, null);
        assertThat(discovery.find(openNow, context(), null, NOW)).extracting(Row::itemId).contains(fixture.itemId());

        exceptions.saveAndFlush(MerchantLocationHourExceptionEntity.closed(UUID.randomUUID(), fixture.nearLocationId(),
                LocalDate.of(2026, 1, 1), OperationType.SHOP, "Holiday"));
        assertThat(discovery.find(openNow, context(), null, NOW)).isEmpty();
        exceptions.deleteAll();
        exceptions.saveAndFlush(MerchantLocationHourExceptionEntity.open(UUID.randomUUID(), fixture.nearLocationId(),
                LocalDate.of(2026, 1, 1), OperationType.SHOP, LocalTime.of(16, 0), LocalTime.of(18, 0), "Late hours", 0));
        assertThat(discovery.find(openNow, context(), null, NOW)).extracting(Row::itemId).contains(fixture.itemId());
    }

    private Fixture fixture() {
        return fixture("Coffee");
    }

    private Fixture fixture(String itemName) {
        UUID merchantId = merchants.saveAndFlush(MerchantProfileEntity.create(UUID.randomUUID(), "Near merchant",
                "near-" + UUID.randomUUID(), NOW)).getId();
        UUID locationId = locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(), merchantId,
                "Near", "Near", 10.8, 106.7, NOW)).getId();
        UUID categoryId = category();
        UUID itemId = activeItem(merchantId, CatalogItemType.PRODUCT, ListingKind.STANDARD, categoryId, itemName);
        UUID variantId = variants.saveAndFlush(VariantEntity.createDefault(UUID.randomUUID(), itemId, "Default", NOW)).getId();
        offers.saveAndFlush(LocationVariantEntity.create(UUID.randomUUID(), locationId, variantId, 25_000,
                "VND", true, InventoryMode.UNTRACKED, null, NOW));
        return new Fixture(merchantId, itemId, variantId, locationId, categoryId);
    }

    private UUID activeItem(UUID merchantId, String name) {
        return activeItem(merchantId, CatalogItemType.PRODUCT, ListingKind.STANDARD, category(), name);
    }

    private UUID activeItem(UUID merchantId, CatalogItemType type, ListingKind listingKind, UUID categoryId, String name) {
        CatalogItemEntity item = CatalogItemEntity.create(UUID.randomUUID(), merchantId, type,
                listingKind, categoryId, name, "item-" + UUID.randomUUID(), null, NOW);
        item.publish(NOW);
        return items.saveAndFlush(item).getId();
    }

    private UUID category() {
        return categories.saveAndFlush(CategoryEntity.create(UUID.randomUUID(), null, "Food", "food-" + UUID.randomUUID(),
                CategoryCatalogType.BOTH, CategoryStatus.ACTIVE, 0)).getId();
    }

    private static CatalogDiscoveryQuery query(CatalogSort sort, int radius) {
        return new CatalogDiscoveryQuery(null, null, null, null, 10.8, 106.7, null, radius,
                false, false, null, null, sort, 20, null);
    }

    private static CatalogDiscoveryQuery query(CatalogSort sort, int radius, UUID categoryId) {
        return new CatalogDiscoveryQuery(null, null, null, categoryId, 10.8, 106.7, null, radius,
                false, false, null, null, sort, 20, null);
    }

    private List<UUID> allPages(CatalogDiscoveryQuery query) {
        List<UUID> itemIds = new ArrayList<>();
        CatalogCursor cursor = null;
        while (true) {
            List<Row> candidates = discovery.find(query, context(), cursor, NOW);
            List<Row> page = candidates.stream().limit(query.limit()).toList();
            itemIds.addAll(page.stream().map(Row::itemId).toList());
            if (candidates.size() <= query.limit()) return itemIds;
            cursor = cursor(query.sort(), page.getLast());
        }
    }

    private static void assertTiedSortKey(CatalogSort sort, List<Row> rows) {
        switch (sort) {
            case RELEVANCE -> assertThat(rows).extracting(Row::rank).doesNotContainNull().containsOnly(rows.getFirst().rank());
            case DISTANCE -> assertThat(rows).extracting(Row::distanceMeters).containsOnly(rows.getFirst().distanceMeters());
            case PRICE_ASC, PRICE_DESC -> assertThat(rows).extracting(Row::minPrice).containsOnly(rows.getFirst().minPrice());
            case NEWEST -> assertThat(rows).extracting(Row::createdAt).containsOnly(rows.getFirst().createdAt());
        }
    }

    private static CatalogDiscoveryQuery withLimit(CatalogDiscoveryQuery query, int limit) {
        return new CatalogDiscoveryQuery(query.q(), query.type(), query.listingKind(), query.categoryId(), query.lat(), query.lng(),
                query.addressId(), query.radiusMeters(), query.pickup(), query.openNow(), query.minPrice(), query.maxPrice(),
                query.sort(), limit, query.cursor());
    }

    private static LocationContext context() {
        return new LocationContext(LocationResolutionSource.COORDINATES, new GeoPointFactory().point(10.8, 106.7),
                null, null, ZoneId.of("Asia/Ho_Chi_Minh"));
    }

    private static CatalogCursor cursor(CatalogSort sort, Row row) {
        return switch (sort) {
            case RELEVANCE -> new CatalogCursor(sort, row.rank(), row.distanceMeters(), null, null, row.itemId());
            case DISTANCE -> new CatalogCursor(sort, null, row.distanceMeters(), null, null, row.itemId());
            case PRICE_ASC, PRICE_DESC -> new CatalogCursor(sort, null, null, row.minPrice(), null, row.itemId());
            case DISCOVERY -> throw new AssertionError("Numbered only");
            case NEWEST -> new CatalogCursor(sort, null, null, null, row.createdAt(), row.itemId());
        };
    }

    private record Fixture(UUID merchantId, UUID itemId, UUID variantId, UUID nearLocationId, UUID categoryId) {}
}
