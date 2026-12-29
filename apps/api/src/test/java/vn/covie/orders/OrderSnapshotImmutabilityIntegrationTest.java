package vn.covie.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.api.ShowcaseController;
import vn.covie.promotions.application.DealService;
import vn.covie.promotions.application.MerchantPromotionDraftService;
import vn.covie.checkout.api.dto.CheckoutPreviewRequest;
import vn.covie.checkout.application.CheckoutCommitService;
import vn.covie.checkout.application.CheckoutPreviewService;
import vn.covie.checkout.model.CheckoutSourceType;
import vn.covie.checkout.model.FulfillmentMethod;
import vn.covie.orders.api.dto.OrderDetailResponse;
import vn.covie.orders.application.OrderReadService;
import vn.covie.shared.commerce.PaymentMethod;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.security.SystemRole;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.support.PostgresIntegrationTest;

@org.springframework.test.context.TestPropertySource(properties = "covie.growth.sandbox=true")
class OrderSnapshotImmutabilityIntegrationTest extends PostgresIntegrationTest {
    @Autowired CheckoutPreviewService previews;
    @Autowired CheckoutCommitService commits;
    @Autowired OrderReadService reads;
    @Autowired ObjectMapper mapper;
    @Autowired JdbcTemplate jdbc;

    @MockitoBean CurrentActorProvider actors;
    @Autowired vn.covie.appointments.ServiceCalendar calendar;
    @Autowired vn.covie.appointments.AppointmentService appointments;
    @Autowired vn.covie.shared.time.AppClock clock;
    @Autowired vn.covie.orders.application.OrderCommandService commands;

    @Test
    void serviceBookingCommitsAtomicallyAndChangesRequireAgreement() {
        var f=seedFixture();
        var date = configureMorning(f);
        var slots = calendar.availability(f.locationId(),date).slots();
        actAs(f.buyerId(), SystemRole.USER);
        var request=new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(new CheckoutPreviewRequest.DirectItem(f.serviceOfferId(),1)),FulfillmentMethod.SERVICE,f.addressId(),PaymentMethod.COD);
        var order=commits.commit(f.buyerId(),previews.preview(request).checkoutToken(),slots.getFirst().start()).id();
        assertThat(calendar.availability(f.locationId(),date).slots().getFirst().remaining()).isZero();
        String second=previews.preview(request).checkoutToken();
        assertThatThrownBy(()->commits.commit(f.buyerId(),second,slots.getFirst().start())).isInstanceOf(ApiException.class);
        assertThat(jdbc.queryForObject("select count(*) from orders where buyer_user_id=?",Integer.class,f.buyerId())).isOne();
        actAs(f.merchantUserId(), SystemRole.USER);
        appointments.change(order,new vn.covie.appointments.AppointmentService.Change("ASSIGN",null,f.merchantUserId(),0));
        commands.confirm(order,UUID.randomUUID().toString());
        actAs(f.buyerId(), SystemRole.USER);
        var proposed=appointments.change(order,new vn.covie.appointments.AppointmentService.Change("PROPOSE",slots.getLast().start(),null,1));
        assertThat(proposed.start()).isEqualTo(slots.getFirst().start());
        assertThatThrownBy(()->appointments.change(order,new vn.covie.appointments.AppointmentService.Change("ACCEPT",null,null,2)))
                .isInstanceOf(ApiException.class);
        actAs(f.merchantUserId(), SystemRole.USER);
        var moved=appointments.change(order,new vn.covie.appointments.AppointmentService.Change("ACCEPT",null,null,2));
        assertThat(moved.start()).isEqualTo(slots.getLast().start());
        assertThat(calendar.availability(f.locationId(),date).slots().getFirst().remaining()).isOne();
        jdbc.update("update service_appointments set starts_at=? where order_id=?",Timestamp.from(clock.now().plusSeconds(300)),order);
        // A concurrent scheduler can own the SKIP LOCKED row until its transaction commits.
        org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(5)).untilAsserted(() -> {
            appointments.remind();
            assertThat(jdbc.queryForObject("select count(*) from notifications where related_entity_id=? and user_id=? and title like 'Sắp đến%'",
                    Integer.class,order,f.buyerId())).isOne();
        });
        appointments.remind();
        assertThat(jdbc.queryForObject("select count(*) from notifications where related_entity_id=? and user_id=? and title like 'Sắp đến%'",
                Integer.class,order,f.buyerId())).isOne();
        commands.cancel(order,UUID.randomUUID().toString(),new vn.covie.orders.api.dto.CancelOrderRequest("SELLER_CANCELLED",null));
        assertThat(calendar.availability(f.locationId(),date).slots().getLast().remaining()).isOne();
    }

    @ParameterizedTest
    @ValueSource(strings = {"FIXED", "NEGOTIATED"})
    void shippingChangeBeforeCommitRequiresFreshPreviewWithoutCreatingOrder(String mode) {
        Fixture fixture = seedFixture();
        actAs(fixture.buyerId(), SystemRole.USER);
        var request = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT, null,
                List.of(new CheckoutPreviewRequest.DirectItem(fixture.productOfferId(), 1)),
                FulfillmentMethod.SELLER_DELIVERY, fixture.addressId(), PaymentMethod.COD);
        String token = previews.preview(request).checkoutToken();
        jdbc.update("delete from shipping_rules where shipping_policy_id=?", fixture.shippingPolicyId());
        jdbc.update("update shipping_policies set mode=?,base_fee=?,rule_match_mode=null,version=version+1 where id=?",
                mode, mode.equals("NEGOTIATED") ? null : 5000L, fixture.shippingPolicyId());
        for (int attempt = 0; attempt < 2; attempt++) {
            assertThatThrownBy(() -> commits.commit(fixture.buyerId(), token))
                    .isInstanceOfSatisfying(ApiException.class, exception -> {
                        assertThat(exception.status()).isEqualTo(HttpStatus.CONFLICT);
                        assertThat(exception.code()).isEqualTo(ErrorCode.CHECKOUT_CHANGED);
                        assertThat(exception.details().get("changes").toString()).contains("SHIPPING_CHANGED");
                    });
        }
        assertThat(jdbc.queryForObject("select count(*) from orders where buyer_user_id=?", Long.class,
                fixture.buyerId())).isZero();
        assertThat(jdbc.queryForObject("select count(*) from checkout_sessions where user_id=? and consumed_at is not null",
                Long.class, fixture.buyerId())).isZero();
        UUID orderId = commits.commit(fixture.buyerId(), previews.preview(request).checkoutToken()).id();
        var pricing = reads.detail(orderId).pricing();
        assertThat(pricing.shippingFeeType().name()).isEqualTo(mode);
        if (mode.equals("NEGOTIATED")) {
            assertThat(pricing.shippingFee()).isNull();
            assertThat(pricing.totalAmount()).isNull();
            assertThat(pricing.knownTotal()).isEqualTo(10_000L);
        } else {
            assertThat(pricing.shippingFee()).isEqualTo(5_000L);
            assertThat(pricing.totalAmount()).isEqualTo(15_000L);
        }
        assertThat(jdbc.queryForObject("select count(*) from orders where buyer_user_id=?", Long.class,
                fixture.buyerId())).isEqualTo(1L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"FIXED", "CONDITIONAL", "NEGOTIATED"})
    void deliveryPricingRetainsPaidOrUnknownFeeAfterPolicyChanges(String mode) {
        Fixture fixture = seedFixture();
        jdbc.update("delete from shipping_rules where shipping_policy_id=?", fixture.shippingPolicyId());
        jdbc.update("update shipping_policies set mode=?,base_fee=?,rule_match_mode=? where id=?",
                mode, mode.equals("NEGOTIATED") ? null : 5000L,
                mode.equals("CONDITIONAL") ? "ANY" : null, fixture.shippingPolicyId());
        if (mode.equals("CONDITIONAL")) {
            jdbc.update("insert into shipping_rules(id,shipping_policy_id,condition_type,operator,threshold_value,"
                    + "action_type,priority,enabled) values (?,?,'ORDER_AMOUNT_MIN','GTE',20000,'FREE_SHIPPING',0,true)",
                    UUID.randomUUID(), fixture.shippingPolicyId());
        }
        actAs(fixture.buyerId(), SystemRole.USER);
        UUID orderId = checkout(fixture.productOfferId(), FulfillmentMethod.SELLER_DELIVERY, fixture.addressId());
        var original = reads.detail(orderId);
        assertThat(original.pricing().subtotal()).isEqualTo(10_000L);
        assertThat(original.pricing().shippingFeeType().name()).isEqualTo(mode);
        if (mode.equals("NEGOTIATED")) {
            assertThat(original.pricing().shippingFee()).isNull();
            assertThat(original.pricing().totalAmount()).isNull();
            assertThat(original.pricing().knownTotal()).isEqualTo(10_000L);
            assertThat(json(original.fulfillment().shippingPolicy()).path("effectiveShippingFee").isNull()).isTrue();
        } else {
            assertThat(original.pricing().shippingFee()).isEqualTo(5_000L);
            assertThat(original.pricing().totalAmount()).isEqualTo(15_000L);
            assertThat(original.pricing().knownTotal()).isEqualTo(15_000L);
            assertThat(json(original.fulfillment().shippingPolicy()).path("effectiveShippingFee").asLong())
                    .isEqualTo(5_000L);
        }
        assertThat(json(original.fulfillment().shippingPolicy()).path("matchedRuleIds")).isEmpty();
        jdbc.update("update shipping_policies set mode='FIXED',base_fee=99000,rule_match_mode=null,version=version+1 where id=?",
                fixture.shippingPolicyId());
        var after = reads.detail(orderId);
        assertThat(after.pricing()).isEqualTo(original.pricing());
        assertThat(after.fulfillment().shippingPolicy()).isEqualTo(original.fulfillment().shippingPolicy());
    }

    @Test
    void committedOrdersRetainFulfillmentSnapshotsForEveryAuthorizedRoleAfterSourcesChange() {
        Fixture fixture = seedFixture();
        actAs(fixture.buyerId(), SystemRole.USER);

        UUID productOrderId = checkout(fixture.productOfferId(), FulfillmentMethod.SELLER_DELIVERY,
                fixture.addressId());
        UUID serviceOrderId = checkout(fixture.serviceOfferId(), FulfillmentMethod.SERVICE,
                fixture.addressId());
        int productDistance = distance("product_fulfillments", productOrderId);
        int serviceDistance = distance("service_fulfillments", serviceOrderId);
        assertThat(productDistance).isPositive();
        assertThat(serviceDistance).isPositive();

        var storedSummaries = reads.myOrders(fixture.buyerId()).items();
        assertThat(storedSummaries).hasSize(2);
        assertThat(storedSummaries.stream().flatMap(order -> order.items().stream()).map(item -> item.name()))
                .containsExactlyInAnyOrder("Original product", "Original service");

        mutateSources(fixture);

        assertThat(reads.myOrders(fixture.buyerId()).items()).isEqualTo(storedSummaries);
        var firstSummaryPage = reads.myOrders(fixture.buyerId(), 1, null);
        assertThat(firstSummaryPage.items()).hasSize(1);
        assertThat(firstSummaryPage.nextCursor()).isNotBlank();
        var secondSummaryPage = reads.myOrders(fixture.buyerId(), 1, firstSummaryPage.nextCursor());
        assertThat(secondSummaryPage.items()).hasSize(1);
        assertThat(secondSummaryPage.nextCursor()).isNull();
        var pagedSummaries = new java.util.ArrayList<>(firstSummaryPage.items());
        pagedSummaries.addAll(secondSummaryPage.items());
        assertThat(pagedSummaries).containsExactlyInAnyOrderElementsOf(storedSummaries);
        assertThat(reads.myOrders(fixture.unrelatedId(), 1, null).items()).isEmpty();

        for (Actor actor : List.of(
                new Actor(fixture.buyerId(), Set.of(SystemRole.USER)),
                new Actor(fixture.merchantUserId(), Set.of(SystemRole.USER)),
                new Actor(fixture.adminId(), Set.of(SystemRole.ADMIN)))) {
            actAs(actor.userId(), actor.roles().toArray(SystemRole[]::new));
            assertProductSnapshots(reads.detail(productOrderId), fixture, productDistance);
            assertServiceSnapshots(reads.detail(serviceOrderId), fixture, serviceDistance);
        }

        actAs(fixture.unrelatedId(), SystemRole.USER);
        for (UUID orderId : List.of(productOrderId, serviceOrderId)) {
            assertThatThrownBy(() -> reads.detail(orderId))
                    .isInstanceOfSatisfying(ApiException.class, exception -> {
                        assertThat(exception.status()).isEqualTo(HttpStatus.NOT_FOUND);
                        assertThat(exception.code()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND);
                        assertThat(exception.details()).isEmpty();
                    });
        }
    }

    private UUID checkout(UUID offerId, FulfillmentMethod fulfillmentMethod, UUID addressId) {
        CheckoutPreviewRequest request = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT, null,
                List.of(new CheckoutPreviewRequest.DirectItem(offerId, 1)), fulfillmentMethod, addressId,
                PaymentMethod.COD);
        String token = previews.preview(request).checkoutToken();
        return commits.commit(currentActor().userId(), token).id();
    }

    private void assertProductSnapshots(OrderDetailResponse order, Fixture fixture, int distance) {
        assertThat(order.pricing().subtotal()).isEqualTo(10_000L);
        assertThat(order.pricing().shippingFee()).isZero();
        assertThat(order.pricing().knownTotal()).isEqualTo(10_000L);
        assertThat(order.pricing().totalAmount()).isEqualTo(10_000L);
        JsonNode item = json(order.items().getFirst().snapshot());
        assertThat(item.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(item.path("name").asText()).isEqualTo("Original product");
        assertThat(item.path("variantName").asText()).isEqualTo("Original product variant");
        assertThat(item.path("sku").asText()).isEqualTo("PRODUCT-SKU");
        assertThat(item.path("unitPrice").asLong()).isEqualTo(10_000L);
        assertThat(item.path("preparationTimeMinutes").asInt()).isEqualTo(15);

        var fulfillment = order.fulfillment();
        assertThat(fulfillment.distanceMeters()).isEqualTo(distance);
        assertAddressSnapshot(json(fulfillment.address()));
        assertBuyerContactSnapshot(json(fulfillment.buyerContact()));
        assertMerchantContactSnapshot(json(fulfillment.merchantContact()), fixture.publicContactId());
        assertLocationSnapshot(json(fulfillment.pickupLocation()));
        assertThat(fulfillment.providerLocation()).isNull();

        JsonNode policy = json(fulfillment.shippingPolicy());
        assertThat(policy.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(policy.path("policyId").asText()).isEqualTo(fixture.shippingPolicyId().toString());
        assertThat(policy.path("baseFee").asLong()).isEqualTo(5_000L);
        assertThat(policy.path("distanceMetersUsed").asInt()).isEqualTo(distance);
        assertThat(policy.path("matchedRuleIds").get(0).asText()).isEqualTo(fixture.shippingRuleId().toString());
        assertThat(policy.path("effectiveShippingFee").asLong()).isZero();
        assertThat(policy.path("rules").get(0).path("thresholdValue").asLong()).isEqualTo(2_000L);
        assertThat(policy.path("rules").get(0).path("enabled").asBoolean()).isTrue();
    }

    private void assertServiceSnapshots(OrderDetailResponse order, Fixture fixture, int distance) {
        JsonNode item = json(order.items().getFirst().snapshot());
        assertThat(item.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(item.path("name").asText()).isEqualTo("Original service");
        assertThat(item.path("variantName").asText()).isEqualTo("Original service variant");
        assertThat(item.path("sku").asText()).isEqualTo("SERVICE-SKU");
        assertThat(item.path("unitPrice").asLong()).isEqualTo(20_000L);
        assertThat(item.path("preparationTimeMinutes").asInt()).isEqualTo(30);

        var fulfillment = order.fulfillment();
        assertThat(fulfillment.distanceMeters()).isEqualTo(distance);
        assertAddressSnapshot(json(fulfillment.address()));
        assertBuyerContactSnapshot(json(fulfillment.buyerContact()));
        assertMerchantContactSnapshot(json(fulfillment.merchantContact()), fixture.publicContactId());
        assertLocationSnapshot(json(fulfillment.providerLocation()));
        assertThat(fulfillment.pickupLocation()).isNull();
        assertThat(fulfillment.shippingPolicy()).isNull();
    }

    private static void assertAddressSnapshot(JsonNode address) {
        assertThat(address.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(address.path("label").asText()).isEqualTo("Original address");
        assertThat(address.path("recipientName").asText()).isEqualTo("Original buyer");
        assertThat(address.path("phone").asText()).isEqualTo("0900000001");
        assertThat(address.path("addressText").asText()).isEqualTo("10 Original Street");
        assertThat(address.path("latitude").asDouble()).isEqualTo(10.805);
        assertThat(address.path("longitude").asDouble()).isEqualTo(106.705);
    }

    private static void assertBuyerContactSnapshot(JsonNode contact) {
        assertThat(contact.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(contact.path("recipientName").asText()).isEqualTo("Original buyer");
        assertThat(contact.path("phone").asText()).isEqualTo("0900000001");
    }

    private static void assertMerchantContactSnapshot(JsonNode contact, UUID publicContactId) {
        assertThat(contact.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(contact.path("contacts")).hasSize(1);
        JsonNode value = contact.path("contacts").get(0);
        assertThat(value.path("id").asText()).isEqualTo(publicContactId.toString());
        assertThat(value.path("type").asText()).isEqualTo("PHONE");
        assertThat(value.path("value").asText()).isEqualTo("0900000002");
        assertThat(value.path("primary").asBoolean()).isTrue();
    }

    private static void assertLocationSnapshot(JsonNode location) {
        assertThat(location.path("schemaVersion").asInt()).isEqualTo(1);
        assertThat(location.path("name").asText()).isEqualTo("Original location");
        assertThat(location.path("addressText").asText()).isEqualTo("1 Original Market");
        assertThat(location.path("latitude").asDouble()).isEqualTo(10.8);
        assertThat(location.path("longitude").asDouble()).isEqualTo(106.7);
        assertThat(location.path("sellerDeliveryEnabled").asBoolean()).isTrue();
        assertThat(location.path("serviceEnabled").asBoolean()).isTrue();
    }

    private JsonNode json(Object value) {
        return mapper.valueToTree(value);
    }

    private java.time.LocalDate configureMorning(Fixture f) {
        actAs(f.merchantUserId(), SystemRole.USER);
        var date=clock.now().atZone(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate().plusDays(1);
        var window=new vn.covie.merchants.api.dto.TimeIntervalRequest(java.time.LocalTime.of(9,0),java.time.LocalTime.NOON);
        var days=java.util.stream.IntStream.rangeClosed(1,7).mapToObj(i->
                new vn.covie.merchants.api.dto.DayScheduleRequest(i,vn.covie.merchants.model.OperationType.SHOP,false,List.of(window))).toList();
        calendar.save(f.merchantId(),f.locationId(),new vn.covie.appointments.ServiceCalendar.Rules(60,1,0,days));
        var slots=calendar.availability(f.locationId(),date).slots();
        assertThat(slots).hasSize(3);
        return date;
    }

    @Test
    void twoCustomersCannotCommitTheLastSlotTogether() throws Exception {
        var shop = seedFixture();
        var other = seedFixture();
        var day = configureMorning(shop);
        var start = calendar.availability(shop.locationId(), day).slots().getFirst().start();
        var identity = new ThreadLocal<CurrentActor>();
        when(actors.currentActor()).thenAnswer(call -> identity.get());
        var gate = new java.util.concurrent.CyclicBarrier(2);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var tasks = List.of(shop, other).stream().map(customer -> pool.submit(() -> {
                identity.set(new CurrentActor(customer.buyerId(), Set.of(SystemRole.USER), UUID.randomUUID()));
                var request = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT, null,
                        List.of(new CheckoutPreviewRequest.DirectItem(shop.serviceOfferId(), 1)),
                        FulfillmentMethod.SERVICE, customer.addressId(), PaymentMethod.COD);
                String token = previews.preview(request).checkoutToken();
                gate.await(10, java.util.concurrent.TimeUnit.SECONDS);
                try {
                    commits.commit(customer.buyerId(), token, start);
                    return true;
                } catch (ApiException conflict) {
                    assertThat(conflict.status()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(conflict.getMessage()).contains("Khung giờ");
                    return false;
                } finally {
                    identity.remove();
                }
            })).toList();
            assertThat(List.of(tasks.getFirst().get(), tasks.getLast().get())).containsExactlyInAnyOrder(true, false);
        }
        assertThat(jdbc.queryForObject("select count(*) from orders where merchant_location_id=?",
                Integer.class, shop.locationId())).isOne();
    }

    @Autowired ShowcaseController storefront;

    @Test
    void showcaseFiltersUnavailableItemsAndProtectsMerchantEdits() throws Exception {
        var f = seedFixture();
        var other = seedFixture();
        configureMorning(f);
        var ids = List.of(f.productItemId());
        var design = new ShowcaseController.Design("clay", ids,
                List.of(new ShowcaseController.Shelf("Bộ sưu tập", ids)));
        var edit = new ShowcaseController.Edit(design, null, null);
        var invalid = new ShowcaseController.Design("jade", List.of(other.productItemId()), List.of());
        assertThatThrownBy(() -> storefront.save(f.merchantId(), "\"v0\"",
                new ShowcaseController.Edit(invalid, null, null))).isInstanceOf(ApiException.class);
        storefront.save(f.merchantId(), "\"v0\"", edit);
        assertThatThrownBy(() -> storefront.save(f.merchantId(), "\"v0\"", edit)).isInstanceOf(ApiException.class);
        var thread = UUID.randomUUID();
        jdbc.update("insert into chat_threads(id,buyer_id,merchant_id,topic,subject_id,subject) values(?,?,?,'STORE',?,'Hi')",
                thread, f.buyerId(), f.merchantId(), f.merchantId());
        jdbc.update("""
                insert into chat_messages(thread_id,sender,seller,request_id,kind,content,created_at)
                values(?,?,false,gen_random_uuid(),'TEXT','Hi',now()-interval '5 minutes'),
                      (?,?,true,gen_random_uuid(),'TEXT','Hi',now())
                """,thread,f.buyerId(),thread,f.merchantUserId());
        var page = storefront.showcase(f.merchantId());
        assertThat(page.design()).isEqualTo(design);
        assertThat(page.hours()).hasSize(7);
        assertThat(page.replies()).isEqualTo(new ShowcaseController.Replies(1,1,5L));
        actAs(f.buyerId(), SystemRole.USER);
        assertThatThrownBy(() -> storefront.editor(f.merchantId())).isInstanceOf(ApiException.class);
        jdbc.update("update catalog_items set listing_status='PAUSED' where id=?",f.productItemId());
        assertThat(storefront.showcase(f.merchantId()).design().collections()).isEmpty();
        assertThat(storefront.showcase(f.merchantId()).design().featured()).isEmpty();
    }

    @Autowired vn.covie.chat.ChatController chat;

    @Test
    void chatWritesOnePrivateNoticeForRecipientEvenOnRetry() {
        var f = seedFixture();
        actAs(f.buyerId(), SystemRole.USER);
        var thread = UUID.randomUUID();
        jdbc.update("insert into chat_threads(id,buyer_id,merchant_id,location_id,topic,subject_id,subject) values(?,?,?,?,'STORE',?,'Hi')",
                thread, f.buyerId(), f.merchantId(), f.locationId(), f.merchantId());
        var request = new vn.covie.chat.ChatController.Send(UUID.randomUUID(),
                vn.covie.chat.ChatController.Kind.TEXT, "Private example", null, null);
        chat.send(thread,request);
        chat.send(thread,request);
        assertThat(jdbc.queryForList("select user_id from notifications where related_entity_id=? and notification_type='CHAT_MESSAGE'",
                UUID.class,thread)).containsExactly(f.merchantUserId());
        assertThat(jdbc.queryForObject("select payload::text from notifications where related_entity_id=?",String.class,thread))
                .doesNotContain("Private example");
    }

    @Autowired DealService deals;
    @Autowired MerchantPromotionDraftService drafts;

    private UUID launch(Fixture f, DealService.Kind kind, List<UUID> items) {
        actAs(f.merchantUserId(), SystemRole.USER);
        var draft = drafts.create(f.merchantId(), new MerchantPromotionDraftService.PromotionDraftRequest(
                "TEST-"+kind,"Test offer",null,"PERCENT",10L,10000L,null,null,null));
        var id = deals.launch(f.merchantId(),new DealService.Launch(draft.id(),draft.version(),kind,
                null,clock.now().plusSeconds(7200),2,items));
        actAs(f.buyerId(), SystemRole.USER);
        return id;
    }

    @Autowired vn.covie.catalog.application.CatalogDetailService catalogDetails;
    @Autowired vn.covie.catalog.application.CatalogDiscoveryService discovery;
    @Autowired vn.covie.catalog.application.PublicMerchantCatalogService merchantCatalog;
    @Autowired vn.covie.engagement.api.ShoppingController shopping;
    private vn.covie.catalog.api.dto.discovery.CatalogDiscoveryQuery discoveryQuery(Fixture f) {
        UUID category=jdbc.queryForObject("select primary_category_id from catalog_items where id=?",UUID.class,f.productItemId());
        return new vn.covie.catalog.api.dto.discovery.CatalogDiscoveryQuery(null,null,null,category,10.8,106.7,null,5000,
                false,false,null,null,vn.covie.catalog.api.dto.discovery.CatalogSort.NEWEST,24,null);
    }

    @Test
    void targetedSaleCardsAndDetailQuoteTheExactBuyableVariantAndCheckoutRevalidates() {
        var f = seedFixture();
        var other = seedFixture();
        var offer = launch(f, DealService.Kind.SALE, List.of(f.productItemId()));
        var offered = deals.feed(f.merchantId()).offers().getFirst();
        assertThat(offered.deal().id()).isEqualTo(offer);
        assertThat(offered.productCards()).hasSize(1);
        var card = offered.productCards().getFirst();
        assertThat(card.id()).isEqualTo(f.productItemId());
        assertThat(card.variantId()).isEqualTo(f.productVariantId());
        assertThat(card.locationId()).isEqualTo(f.locationId());
        assertThat(card.priceFrom().amount()).isEqualTo(10000L);
        assertThat(card.promotion().originalPrice()).isEqualTo(card.priceFrom());
        assertThat(card.promotion().promotionalPrice().amount()).isEqualTo(9000L);
        assertThat(card.promotion().evaluatedAt()).isBetween(card.promotion().startsAt(),card.promotion().endsAt());

        var listed = discovery.discover(discoveryQuery(f),1).page();
        assertThat(listed.totalItems()).isEqualTo(1L);
        assertThat(listed.items().getFirst().promotion().promotionalPrice()).isEqualTo(card.promotion().promotionalPrice());
        assertThat(listed.items().getFirst().variantId()).isEqualTo(card.variantId());
        assertThat(listed.items().getFirst().locationId()).isEqualTo(card.locationId());
        assertThat(merchantCatalog.list(f.merchantId(),24,null).page().items().stream()
                .filter(i->i.id().equals(f.productItemId())).findFirst().orElseThrow().promotion().promotionalPrice())
                .isEqualTo(card.promotion().promotionalPrice());

        assertThat(merchantCatalog.selectedWithPromotions(f.merchantId(),List.of(f.productItemId())).getFirst().promotion().promotionalPrice())
                .isEqualTo(card.promotion().promotionalPrice());
        assertThat(shopping.recentItems(List.of(f.productItemId())).getFirst().promotion().promotionalPrice())
                .isEqualTo(card.promotion().promotionalPrice());

        var extraVariant = UUID.randomUUID();
        var extraOffer = UUID.randomUUID();
        jdbc.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,sort_order,created_at,updated_at,version) values (?,?,'Secondary variant',false,'ACTIVE',1,now(),now(),0)", extraVariant,f.productItemId());
        jdbc.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,6000,'VND',true,'TRACKED',now(),now(),0)",extraOffer,f.locationId(),extraVariant);
        // Ordinary listing must keep the count and quote the actual buyable base variant,
        // rather than advertise the cheaper sold-out variant or suppress its valid sale.
        var cheaper = discovery.discover(discoveryQuery(f),1).page();
        assertThat(cheaper.totalItems()).isEqualTo(1L);
        var actual = cheaper.items().getFirst();
        assertThat(actual.inStock()).isTrue();
        assertThat(actual.priceFrom()).isEqualTo(card.priceFrom());
        assertThat(actual.variantId()).isEqualTo(card.variantId());
        assertThat(actual.locationId()).isEqualTo(card.locationId());
        assertThat(actual.promotion().promotionalPrice()).isEqualTo(card.promotion().promotionalPrice());
        var merchantCard=merchantCatalog.selectedWithPromotions(f.merchantId(),List.of(f.productItemId())).getFirst();
        assertThat(merchantCard.priceFrom()).isEqualTo(card.priceFrom());
        assertThat(merchantCard.variantId()).isEqualTo(card.variantId());
        assertThat(merchantCard.promotion().promotionalPrice()).isEqualTo(card.promotion().promotionalPrice());
        var recent=shopping.recentItems(List.of(f.productItemId())).getFirst();
        assertThat(recent.priceFrom()).isEqualTo(card.priceFrom());
        assertThat(recent.variantId()).isEqualTo(card.variantId());
        assertThat(recent.locationId()).isEqualTo(card.locationId());
        assertThat(recent.promotion().promotionalPrice()).isEqualTo(card.promotion().promotionalPrice());
        // Out of stock cheaper variant is not a card price or a discounted quote.
        var detail = catalogDetails.get(f.productItemId(), f.locationId(), null, null, null);
        var first = detail.variants().stream().filter(v->v.id().equals(f.productVariantId())).findFirst().orElseThrow();
        assertThat(first.offer().promotion().promotionalPrice()).isEqualTo(card.promotion().promotionalPrice());
        assertThat(detail.variants().stream().filter(v->v.id().equals(extraVariant)).findFirst().orElseThrow().offer().promotion()).isNull();
        assertThat(deals.feed(f.merchantId()).offers().getFirst().productCards().getFirst().variantId()).isEqualTo(f.productVariantId());

        actAs(f.buyerId(),SystemRole.USER);
        var req = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(new CheckoutPreviewRequest.DirectItem(f.productOfferId(),1)),FulfillmentMethod.PICKUP,null,PaymentMethod.COD);
        var preview = previews.preview(req);
        assertThat(preview.total()).isEqualTo(card.promotion().promotionalPrice().amount());
        var id = commits.commit(f.buyerId(),preview.checkoutToken()).id();
        assertThat(reads.detail(id).pricing().promotion().itemDiscount()).isEqualTo(1000);
        assertThat(reads.detail(id).pricing().subtotal()).isEqualTo(9000L);
        assertThat(deals.feed(other.merchantId()).offers()).isEmpty();

        // Active interval is half-open, and expired preview tokens cannot buy an outdated quote.
        var stale = previews.preview(req);
        var now = clock.now();
        jdbc.update("update merchant_deals set starts_at=?,ends_at=? where id=?",Timestamp.from(now.minusSeconds(100)),Timestamp.from(now),offer);
        assertThat(deals.feed(f.merchantId()).offers()).isEmpty();
        assertThat(catalogDetails.get(f.productItemId(),f.locationId(),null,null,null).variants().stream()
                .filter(v->v.id().equals(f.productVariantId())).findFirst().orElseThrow().offer().promotion()).isNull();
        assertThatThrownBy(()->commits.commit(f.buyerId(),stale.checkoutToken())).isInstanceOf(ApiException.class);
        assertThat(previews.preview(req).promotion()).isNull();
        jdbc.update("update merchant_deals set starts_at=?,ends_at=? where id=?",Timestamp.from(now.plusSeconds(60)),Timestamp.from(now.plusSeconds(3600)),offer);
        assertThat(deals.feed(f.merchantId()).offers()).isEmpty();
        assertThat(previews.preview(req).promotion()).isNull();
    }

    @Test
    void conditionalAndFixedDealsKeepHonestOneUnitPrices() {
        var f=seedFixture();
        var d=launch(f,DealService.Kind.SALE,List.of(f.productItemId()));
        var req=new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(new CheckoutPreviewRequest.DirectItem(f.productOfferId(),1)),FulfillmentMethod.PICKUP,null,PaymentMethod.COD);
        jdbc.update("update merchant_deals set minimum=20000 where id=?",d);
        var card=deals.feed(f.merchantId()).offers().getFirst().productCards().getFirst();
        assertThat(card.promotion()).isNull();
        assertThat(previews.preview(req).promotion()).isNull();

        jdbc.update("update merchant_deals set minimum=0,discount_type='FIXED_VND',discount_value=2500 where id=?",d);
        var sale=deals.feed(f.merchantId()).offers().getFirst().productCards().getFirst().promotion();
        assertThat(sale.originalPrice().amount()).isEqualTo(10000);
        assertThat(sale.promotionalPrice().amount()).isEqualTo(7500);
        assertThat(previews.preview(req).total()).isEqualTo(7500);

        jdbc.update("update merchant_deals set discount_value=20000 where id=?",d);
        // Checkout's fixed amount caps at gross, but no unconditional free-item price advertised.
        assertThat(deals.feed(f.merchantId()).offers().getFirst().productCards().getFirst().promotion()).isNull();
        assertThat(previews.preview(req).promotion().itemDiscount()).isEqualTo(10000);
        jdbc.update("update merchant_deals set kind='BULK',min_quantity=2,discount_value=2500 where id=?",d);
        assertThat(deals.feed(f.merchantId()).offers().getFirst().productCards().getFirst().promotion()).isNull();
        assertThat(previews.preview(req).promotion()).isNull();
    }

    @Test
    void merchantDiscountsAreScopedRecheckedAndRecorded() {
        var f = seedFixture();
        var other = seedFixture();
        var voucher = launch(f,DealService.Kind.VOUCHER,List.of());
        var one = List.of(new CheckoutPreviewRequest.DirectItem(f.productOfferId(),1));
        var request = new CheckoutPreviewRequest(null, CheckoutSourceType.DIRECT,null,null,null,one,
                FulfillmentMethod.PICKUP,null,PaymentMethod.COD,"test-voucher");
        var price = previews.preview(request);
        assertThat(price.total()).isEqualTo(9000L);
        assertThat(price.promotion().originalSubtotal()).isEqualTo(10000L);
        var id = commits.commit(f.buyerId(),price.checkoutToken()).id();
        assertThat(reads.detail(id).pricing().promotion()).isEqualTo(price.promotion());
        var stale = previews.preview(request);
        actAs(other.merchantUserId(),SystemRole.USER);
        assertThatThrownBy(()->deals.stop(f.merchantId(),voucher)).isInstanceOf(ApiException.class);
        actAs(f.merchantUserId(),SystemRole.USER);
        assertThat(deals.dashboard(f.merchantId()).reports().getFirst().orders()).isOne();
        deals.stop(f.merchantId(),voucher);
        actAs(f.buyerId(),SystemRole.USER);
        assertThatThrownBy(()->commits.commit(f.buyerId(),stale.checkoutToken())).isInstanceOf(ApiException.class);
        assertThat(reads.detail(id).pricing().subtotal()).isEqualTo(9000L);
        assertThat(deals.feed(f.merchantId()).offers()).isEmpty();
        launch(f,DealService.Kind.RETURNING,List.of());
        var cart = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,one,FulfillmentMethod.PICKUP,null,PaymentMethod.COD);
        assertThat(previews.preview(cart).promotion()).isNull();
        jdbc.update("update orders set status='COMPLETED',completed_at=now(),closed_at=now() where id=?",id);
        assertThat(previews.preview(cart).promotion().kind()).isEqualTo(DealService.Kind.RETURNING);
        actAs(f.merchantUserId(),SystemRole.USER);
        var report = deals.dashboard(f.merchantId()).reports().getFirst();
        assertThat(report.revenue()).isEqualTo(9000L);
        assertThat(report.saved()).isEqualTo(1000L);
    }

    @Test
    void bestAutomaticDiscountAndNegotiatedShippingRemainConsistent() {
        var f = seedFixture();
        var extra = insertItem(f.merchantId(),f.locationId(),CatalogItemType.PRODUCT,
                "Extra","Extra variant","EXTRA",5000L,10,Timestamp.from(clock.now()));
        var one = new CheckoutPreviewRequest.DirectItem(f.productOfferId(),1);
        var both = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(one,new CheckoutPreviewRequest.DirectItem(extra.offerId(),1)),FulfillmentMethod.PICKUP,null,PaymentMethod.COD);
        var delivery = new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(one),FulfillmentMethod.SELLER_DELIVERY,f.addressId(),PaymentMethod.COD);
        launch(f,DealService.Kind.COMBO,List.of(f.productItemId(),extra.itemId()));
        assertThat(previews.preview(delivery).promotion()).isNull();
        assertThat(previews.preview(both).total()).isEqualTo(13500L);
        launch(f,DealService.Kind.BULK,List.of(f.productItemId()));
        assertThat(previews.preview(new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(new CheckoutPreviewRequest.DirectItem(f.productOfferId(),3)),FulfillmentMethod.PICKUP,null,
                PaymentMethod.COD)).total()).isEqualTo(27000L);
        launch(f,DealService.Kind.SHIPPING,List.of());
        launch(f,DealService.Kind.SALE,List.of());
        jdbc.update("delete from shipping_rules where shipping_policy_id=?",f.shippingPolicyId());
        jdbc.update("update shipping_policies set mode='FIXED',base_fee=5000,rule_match_mode=null where id=?",f.shippingPolicyId());
        var free = previews.preview(delivery);
        assertThat(free.shippingFee()).isZero();
        assertThat(free.promotion().shippingDiscount()).isEqualTo(5000L);
        assertThat(reads.detail(commits.commit(f.buyerId(),free.checkoutToken()).id()).pricing().totalAmount()).isEqualTo(10000L);
        jdbc.update("update shipping_policies set mode='NEGOTIATED',base_fee=null where id=?",f.shippingPolicyId());
        var pending = previews.preview(delivery);
        assertThat(pending.total()).isNull();
        assertThat(pending.shippingFee()).isNull();
        assertThat(pending.knownTotal()).isEqualTo(9000L);
        assertThat(deals.feed(f.merchantId()).offers()).hasSize(4);
        assertThat(deals.forLocation(f.locationId()).offers()).hasSize(4);
        assertThat(deals.forLocation(UUID.randomUUID()).offers()).isEmpty();
        assertThat(reads.detail(commits.commit(f.buyerId(),pending.checkoutToken()).id()).pricing().totalAmount()).isNull();
    }

    private Fixture seedFixture() {
        Instant now = Instant.now();
        Timestamp timestamp = Timestamp.from(now);
        UUID buyer = UUID.randomUUID();
        UUID merchantUser = UUID.randomUUID();
        UUID admin = UUID.randomUUID();
        UUID unrelated = UUID.randomUUID();
        for (UUID userId : List.of(buyer, merchantUser, admin, unrelated)) {
            jdbc.update("insert into users(id,display_name,account_status,created_at,updated_at,version) "
                    + "values (?,?,'ACTIVE',?,?,0)", userId, "user-" + userId, timestamp, timestamp);
        }

        UUID merchant = UUID.randomUUID();
        UUID membership = UUID.randomUUID();
        UUID location = UUID.randomUUID();
        UUID address = UUID.randomUUID();
        jdbc.update("insert into merchant_profiles(id,name,slug,merchant_status,moderation_status,created_at,updated_at,version) "
                + "values (?,?,?,'ACTIVE','APPROVED',?,?,0)", merchant, "Original merchant",
                "merchant-" + merchant, timestamp, timestamp);
        jdbc.update("insert into merchant_memberships(id,merchant_profile_id,user_id,role,membership_status,joined_at,created_at,version) "
                + "values (?,?,?,'OWNER','ACTIVE',?,?,0)", membership, merchant, merchantUser, timestamp,
                timestamp);
        jdbc.update("insert into merchant_locations(id,merchant_profile_id,name,address_text,geo_point,pin_source,timezone,"
                + "location_status,pickup_enabled,seller_delivery_enabled,service_enabled,minimum_delivery_order,currency_code,"
                + "created_at,updated_at,version) values (?,?,?, ?,ST_GeogFromText('SRID=4326;POINT(106.7 10.8)'),"
                + "'GPS','Asia/Ho_Chi_Minh','ACTIVE',true,true,true,0,'VND',?,?,0)", location, merchant,
                "Original location", "1 Original Market", timestamp, timestamp);
        jdbc.update("insert into user_addresses(id,user_id,label,recipient_name,phone,address_text,geo_point,pin_source,"
                + "is_default,status,created_at,updated_at,version) values (?,?,?,?,?,?,"
                + "ST_GeogFromText('SRID=4326;POINT(106.705 10.805)'),'GPS',true,'ACTIVE',?,?,0)", address,
                buyer, "Original address", "Original buyer", "0900000001", "10 Original Street", timestamp,
                timestamp);

        ItemIds product = insertItem(merchant, location, CatalogItemType.PRODUCT, "Original product",
                "Original product variant", "PRODUCT-SKU", 10_000L, 15, timestamp);
        ItemIds service = insertItem(merchant, location, CatalogItemType.SERVICE, "Original service",
                "Original service variant", "SERVICE-SKU", 20_000L, 30, timestamp);

        UUID productCoverage = UUID.randomUUID();
        UUID serviceCoverage = UUID.randomUUID();
        jdbc.update("insert into delivery_coverages(id,merchant_location_id,coverage_type,radius_enabled,radius_meters,"
                + "area_enabled,coverage_status,created_at,updated_at,version) values (?,?,'PRODUCT_DELIVERY',true,5000,"
                + "false,'ACTIVE',?,?,0)", productCoverage, location, timestamp, timestamp);
        jdbc.update("insert into delivery_coverages(id,merchant_location_id,coverage_type,radius_enabled,radius_meters,"
                + "area_enabled,coverage_status,created_at,updated_at,version) values (?,?,'SERVICE_AREA',true,5000,"
                + "false,'ACTIVE',?,?,0)", serviceCoverage, location, timestamp, timestamp);

        UUID policy = UUID.randomUUID();
        UUID rule = UUID.randomUUID();
        jdbc.update("insert into shipping_policies(id,merchant_location_id,mode,base_fee,currency_code,rule_match_mode,"
                + "policy_status,created_at,updated_at,version) values (?,?,'CONDITIONAL',5000,'VND','ANY','ACTIVE',?,?,0)",
                policy, location, timestamp, timestamp);
        jdbc.update("insert into shipping_rules(id,shipping_policy_id,condition_type,operator,threshold_value,action_type,"
                + "priority,enabled) values (?,?,'DISTANCE_MAX','LTE',2000,'FREE_SHIPPING',0,true)", rule, policy);

        UUID publicContact = UUID.randomUUID();
        UUID privateContact = UUID.randomUUID();
        jdbc.update("insert into merchant_contact_methods(id,merchant_profile_id,merchant_location_id,contact_type,value,"
                + "is_primary,is_public,status,created_at,version) values (?,?,null,'PHONE',?,true,true,'ACTIVE',?,0)",
                publicContact, merchant, "0900000002", timestamp);
        jdbc.update("insert into merchant_contact_methods(id,merchant_profile_id,merchant_location_id,contact_type,value,"
                + "is_primary,is_public,status,created_at,version) values (?,?,?,'OTHER',?,false,false,'ACTIVE',?,0)",
                privateContact, merchant, location, "private-value", timestamp);

        return new Fixture(buyer, merchantUser, admin, unrelated, merchant, location, address,
                product.itemId(), product.variantId(), product.offerId(), service.itemId(), service.variantId(),
                service.offerId(), publicContact, policy, rule);
    }

    private ItemIds insertItem(UUID merchantId, UUID locationId, CatalogItemType type, String itemName,
            String variantName, String sku, long price, int preparationMinutes, Timestamp timestamp) {
        UUID category = UUID.randomUUID();
        UUID item = UUID.randomUUID();
        UUID variant = UUID.randomUUID();
        UUID offer = UUID.randomUUID();
        jdbc.update("insert into categories(id,name,slug,catalog_type,status,sort_order,version) values (?,?,?,?,'ACTIVE',0,0)",
                category, type.name() + " category", "category-" + category, type.name());
        jdbc.update("insert into catalog_items(id,merchant_profile_id,item_type,listing_kind,primary_category_id,name,slug,"
                + "listing_status,moderation_status,created_at,updated_at,version) values (?,?,?,'STANDARD',?,?,?,"
                + "'ACTIVE','APPROVED',?,?,0)", item, merchantId, type.name(), category, itemName, "item-" + item,
                timestamp, timestamp);
        jdbc.update("insert into variants(id,catalog_item_id,sku,variant_name,is_default,variant_status,sort_order,"
                + "created_at,updated_at,version) values (?,?,?,?,true,'ACTIVE',0,?,?,0)", variant, item, sku,
                variantName, timestamp, timestamp);
        jdbc.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,"
                + "inventory_mode,preparation_time_minutes,created_at,updated_at,version) values (?,?,?,?,'VND',true,"
                + "?,?,?,?,0)", offer, locationId, variant, price, type==CatalogItemType.SERVICE ? null : "UNTRACKED",
                preparationMinutes, timestamp, timestamp);
        return new ItemIds(item, variant, offer);
    }

    private void mutateSources(Fixture fixture) {
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("update catalog_items set name='Changed item',updated_at=?,version=version+1 where id in (?,?)",
                now, fixture.productItemId(), fixture.serviceItemId());
        jdbc.update("update variants set variant_name='Changed variant',sku='CHANGED-SKU',updated_at=?,version=version+1 "
                + "where id in (?,?)", now, fixture.productVariantId(), fixture.serviceVariantId());
        jdbc.update("update location_variants set price=99999,preparation_time_minutes=99,updated_at=?,version=version+1 "
                + "where id in (?,?)", now, fixture.productOfferId(), fixture.serviceOfferId());
        jdbc.update("update user_addresses set label='Changed address',recipient_name='Changed buyer',phone='0999999999',"
                + "address_text='Changed Street',geo_point=ST_GeogFromText('SRID=4326;POINT(107 11)'),updated_at=?,"
                + "version=version+1 where id=?", now, fixture.addressId());
        jdbc.update("update merchant_locations set name='Changed location',address_text='Changed Market',"
                + "geo_point=ST_GeogFromText('SRID=4326;POINT(107 11)'),updated_at=?,version=version+1 where id=?",
                now, fixture.locationId());
        jdbc.update("update merchant_contact_methods set value='0999999998',version=version+1 where id=?",
                fixture.publicContactId());
        jdbc.update("update shipping_policies set base_fee=99000,updated_at=?,version=version+1 where id=?", now,
                fixture.shippingPolicyId());
        jdbc.update("update shipping_rules set threshold_value=1,enabled=false where id=?", fixture.shippingRuleId());
    }

    private int distance(String table, UUID orderId) {
        return jdbc.queryForObject("select distance_meters from " + table + " where order_id=?", Integer.class,
                orderId);
    }

    private void actAs(UUID userId, SystemRole... roles) {
        when(actors.currentActor()).thenReturn(new CurrentActor(userId, Set.of(roles), UUID.randomUUID()));
    }

    private CurrentActor currentActor() { return actors.currentActor(); }

    @Autowired vn.covie.cart.application.CartService batchCarts;
    @Autowired vn.covie.checkout.application.BatchCheckoutService batchCommits;

    @Test
    void batchVoucherIsMerchantScopedAndMixedServiceCartRemainsSeparate() {
        var f=seedFixture();
        var other=seedFixture();
        var voucherId=launch(f,DealService.Kind.VOUCHER,List.of());
        actAs(f.buyerId(),SystemRole.USER);
        var buyA=batchCarts.add(new vn.covie.cart.api.dto.AddCartItemRequest(f.productOfferId(),1));
        var buyB=batchCarts.add(new vn.covie.cart.api.dto.AddCartItemRequest(other.productOfferId(),1));
        var service=batchCarts.add(new vn.covie.cart.api.dto.AddCartItemRequest(f.serviceOfferId(),1));
        assertThat(buyA.id()).isNotEqualTo(service.id());
        assertThat(buyA.merchantLocationId()).isEqualTo(service.merchantLocationId());
        CheckoutPreviewRequest a=batchRequest(buyA,FulfillmentMethod.PICKUP,null,"TEST-VOUCHER");
        CheckoutPreviewRequest bWrong=batchRequest(buyB,FulfillmentMethod.PICKUP,null,"TEST-VOUCHER");
        assertThatThrownBy(()->previews.preview(bWrong)).isInstanceOf(ApiException.class);
        var qA=previews.preview(a);
        var qB=previews.preview(batchRequest(buyB,FulfillmentMethod.PICKUP,null,null));
        var qS=previews.preview(batchRequest(service,FulfillmentMethod.SERVICE,f.addressId(),null));
        assertThat(qA.total()).isEqualTo(9000L);
        assertThat(qB.total()).isEqualTo(10000L);
        assertThat(qB.promotion()).isNull();
        assertThat(qS.shippingFee()).isNull();
        assertThat(qS.total()).isNotNull();
        var result=batchCommits.commit(f.buyerId(),new vn.covie.checkout.api.dto.BatchCheckoutCommitRequest(List.of(
                new vn.covie.checkout.api.dto.BatchCheckoutCommitRequest.Group(buyA.id(),qA.checkoutToken(),null,"Product note"),
                new vn.covie.checkout.api.dto.BatchCheckoutCommitRequest.Group(buyB.id(),qB.checkoutToken(),null,null),
                new vn.covie.checkout.api.dto.BatchCheckoutCommitRequest.Group(service.id(),qS.checkoutToken(),null,"Service note"))));
        var oa=reads.detail(result.orders().get(0).id());
        var ob=reads.detail(result.orders().get(1).id());
        var os=reads.detail(result.orders().get(2).id());
        assertThat(oa.pricing().promotion().dealId()).isEqualTo(voucherId);
        assertThat(ob.pricing().promotion()).isNull();
        assertThat(os.type()).isEqualTo(vn.covie.orders.model.OrderType.SERVICE);
        assertThat(os.timeline().stream().anyMatch(e->"Service note".equals(e.note()))).isTrue();
        assertThat(batchCarts.list()).isEmpty();
    }

    private CheckoutPreviewRequest batchRequest(vn.covie.cart.api.dto.CartResponse cart,
            FulfillmentMethod mode,UUID address,String voucher) {
        var source=new CheckoutPreviewRequest.Source(CheckoutSourceType.CART,cart.id(),null,null,
                cart.items().stream().map(vn.covie.cart.api.dto.CartItemResponse::id).toList());
        return new CheckoutPreviewRequest(source,CheckoutSourceType.CART,cart.id(),null,null,null,mode,address,
                PaymentMethod.COD,voucher);
    }

    private record Actor(UUID userId, Set<SystemRole> roles) {}
    private record ItemIds(UUID itemId, UUID variantId, UUID offerId) {}
    private record Fixture(UUID buyerId, UUID merchantUserId, UUID adminId, UUID unrelatedId, UUID merchantId,
            UUID locationId, UUID addressId, UUID productItemId, UUID productVariantId, UUID productOfferId,
            UUID serviceItemId, UUID serviceVariantId, UUID serviceOfferId, UUID publicContactId,
            UUID shippingPolicyId, UUID shippingRuleId) {}
}
