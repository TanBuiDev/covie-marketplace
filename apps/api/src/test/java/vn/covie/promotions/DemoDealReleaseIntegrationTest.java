package vn.covie.promotions;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.sql.Timestamp;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.catalog.application.CatalogDetailService;
import vn.covie.checkout.application.CheckoutPreviewService;
import vn.covie.checkout.application.CheckoutCommitService;
import vn.covie.checkout.api.dto.CheckoutPreviewRequest;
import vn.covie.checkout.model.CheckoutSourceType;
import vn.covie.checkout.model.FulfillmentMethod;
import vn.covie.orders.application.OrderReadService;
import vn.covie.promotions.application.DealService;
import vn.covie.promotions.application.MerchantPromotionDraftService;
import vn.covie.shared.commerce.PaymentMethod;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.security.SystemRole;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.support.PostgresIntegrationTest;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.when;

@ActiveProfiles(value="demo",inheritProfiles=false)
@TestPropertySource(properties={
    "covie.growth.sandbox=true","covie.growth.demo-release-approved=true",
    "covie.growth.demo-merchant-ids=10000000-0000-4000-8000-000000000001",
    "covie.growth.demo-item-ids=20000000-0000-4000-8000-000000000001,20000000-0000-4000-8000-000000000002"
})
class DemoDealReleaseIntegrationTest extends PostgresIntegrationTest {
    static final UUID MERCHANT=UUID.fromString("10000000-0000-4000-8000-000000000001");
    static final UUID AVAILABLE=UUID.fromString("20000000-0000-4000-8000-000000000001");
    static final UUID SOLD_OUT=UUID.fromString("20000000-0000-4000-8000-000000000002");
    @Autowired JdbcTemplate db;
    @Autowired DealService deals;
    @Autowired MerchantPromotionDraftService drafts;
    @Autowired CatalogDetailService details;
    @Autowired vn.covie.catalog.application.PublicMerchantCatalogService publicCatalog;
    @Autowired CheckoutPreviewService previews;
    @Autowired CheckoutCommitService commits;
    @Autowired OrderReadService orders;
    @Autowired AppClock clock;
    @Autowired vn.covie.inventory.application.InventoryAdjustmentService adjustments;
    @MockitoBean CurrentActorProvider actors;

    @org.springframework.test.context.DynamicPropertySource
    static void ephemeralJwt(org.springframework.test.context.DynamicPropertyRegistry registry) throws Exception {
        var pair=java.security.KeyPairGenerator.getInstance("RSA").generateKeyPair();
        var dir=java.nio.file.Files.createTempDirectory("covie-demo-test-jwt");
        dir.toFile().deleteOnExit();
        var priv=dir.resolve("private.pem");var pub=dir.resolve("public.pem");
        java.nio.file.Files.writeString(priv,java.util.Base64.getEncoder().encodeToString(pair.getPrivate().getEncoded()));
        java.nio.file.Files.writeString(pub,java.util.Base64.getEncoder().encodeToString(pair.getPublic().getEncoded()));
        priv.toFile().deleteOnExit();pub.toFile().deleteOnExit();
        registry.add("covie.auth.jwt.private-key-path",priv::toString);
        registry.add("covie.auth.jwt.public-key-path",pub::toString);
    }

    @Test void exactDemoProfileAuthorizesOnlyScopedBuyableSaleAndRecordsAuditedOrder() {
        assertThat(db.queryForObject("select current_database()",String.class)).isEqualTo("covie_test");
        UUID seller=user(),buyer=user(),stranger=user(),otherMerchant=UUID.randomUUID();
        UUID location=merchant(MERCHANT,seller),foreignLocation=merchant(otherMerchant,seller);
        UUID otherItem=UUID.randomUUID();
        var buyable=item(MERCHANT,location,AVAILABLE,true);
        item(MERCHANT,location,SOLD_OUT,false);
        item(MERCHANT,location,otherItem,true);
        item(otherMerchant,foreignLocation,UUID.randomUUID(),true);
        actor(seller);
        assertThat(deals.dashboard(MERCHANT).demoSaleOnly()).isTrue();
        assertThat(deals.dashboard(MERCHANT).allowedItemIds()).isEmpty();
        var enriched=adjustments.setStock(MERCHANT,buyable[1],"demo-enrich-"+buyable[1],
                new vn.covie.inventory.api.dto.SetStockRequest(12,"MANUAL_ADJUSTMENT","Owner-approved fixture enrichment",0L));
        assertThat(enriched.stockOnHand()).isEqualTo(12);
        assertThat(enriched.version()).isEqualTo(1);
        assertThat(deals.dashboard(MERCHANT).allowedItemIds()).containsExactly(AVAILABLE);
        assertThat(deals.dashboard(otherMerchant).enabled()).isFalse();
        var draft=draft(MERCHANT,"DEMO-ONE",10L);
        var now=clock.now();
        assertThatThrownBy(()->deals.launch(otherMerchant,request(draft,DealService.Kind.SALE,AVAILABLE,now))).isInstanceOf(ApiException.class);
        for(var rejected:List.of(
                request(draft,DealService.Kind.VOUCHER,AVAILABLE,now),
                request(draft,DealService.Kind.SALE,SOLD_OUT,now),
                request(draft,DealService.Kind.SALE,otherItem,now),
                new DealService.Launch(draft.id(),draft.version(),DealService.Kind.SALE,null,now.plusSeconds(3600),1,List.of()),
                new DealService.Launch(draft.id(),draft.version(),DealService.Kind.SALE,null,now.plus(15,ChronoUnit.DAYS),1,List.of(AVAILABLE)),
                request(draft(MERCHANT,"DEMO-TOO-HIGH",31L),DealService.Kind.SALE,AVAILABLE,now),
                request(draft(MERCHANT,"NOT-DEMO",10L),DealService.Kind.SALE,AVAILABLE,now)
        )) assertThatThrownBy(()->deals.launch(MERCHANT,rejected)).isInstanceOf(ApiException.class);
        actor(stranger);
        assertThatThrownBy(()->deals.launch(MERCHANT,request(draft,DealService.Kind.SALE,AVAILABLE,now))).isInstanceOf(ApiException.class);
        actor(seller);
        UUID first=deals.launch(MERCHANT,request(draft,DealService.Kind.SALE,AVAILABLE,now));
        var conflict=draft(MERCHANT,"DEMO-CONFLICT",15L);
        assertThatThrownBy(()->deals.launch(MERCHANT,request(conflict,DealService.Kind.SALE,AVAILABLE,now))).isInstanceOf(ApiException.class);
        assertThat(db.queryForObject("select count(*) from merchant_deals where merchant_id=?",Integer.class,MERCHANT)).isEqualTo(1);
        // Existing legacy coupon on same merchant must never leak through the demo gate.
        UUID legacy=UUID.randomUUID();
        db.update("insert into merchant_deals(id,merchant_id,code,title,kind,discount_type,discount_value,minimum,min_quantity,item_ids,starts_at,ends_at,created_at,created_by) values (?,?,'DEMO-VOUCHER','DEMO ignored','VOUCHER','PERCENT',10,0,1,'{}',?,?,?,?)",
                legacy,MERCHANT,Timestamp.from(now.minusSeconds(5)),Timestamp.from(now.plusSeconds(3600)),Timestamp.from(now),seller);
        assertThat(deals.dashboard(MERCHANT).deals()).extracting(DealService.Deal::id).containsExactly(first);
        assertThatThrownBy(()->deals.stop(MERCHANT,legacy)).isInstanceOf(ApiException.class);
        assertThat(db.queryForObject("select stopped_at is null from merchant_deals where id=?",Boolean.class,legacy)).isTrue();
        UUID outsideSale=UUID.randomUUID();
        db.update("insert into merchant_deals(id,merchant_id,code,title,kind,discount_type,discount_value,minimum,min_quantity,item_ids,starts_at,ends_at,created_at,created_by) values (?,?,'DEMO-OUTSIDE','DEMO outside scope','SALE','PERCENT',10,0,1,?::uuid[],?,?,?,?)",
                outsideSale,MERCHANT,"{"+otherItem+"}",Timestamp.from(now.minusSeconds(5)),Timestamp.from(now.plusSeconds(3600)),Timestamp.from(now),seller);
        assertThatThrownBy(()->deals.stop(MERCHANT,outsideSale)).isInstanceOf(ApiException.class);
        assertThat(db.queryForObject("select stopped_at is null from merchant_deals where id=?",Boolean.class,outsideSale)).isTrue();
        assertThat(deals.dashboard(MERCHANT).deals()).extracting(DealService.Deal::id).containsExactly(first);
        assertThat(deals.feed(null).offers()).hasSize(1);
        assertThat(deals.feed(otherMerchant).enabled()).isFalse();
        UUID cheapVariant=UUID.randomUUID(),cheapOffer=UUID.randomUUID();
        db.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,sort_order,created_at,updated_at,version) values (?,?,'Cheap sold-out variant',false,'ACTIVE',1,now(),now(),0)",cheapVariant,AVAILABLE);
        db.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,5000,'VND',true,'TRACKED',now(),now(),0)",cheapOffer,location,cheapVariant);
        db.update("insert into inventory_balances(location_variant_id,stock_on_hand,reserved_quantity,updated_at,version) values (?,0,0,now(),0)",cheapOffer);
        var expectedPrice=new vn.covie.shared.money.Money(10000,"VND");
        assertThat(deals.salePrices(MERCHANT,AVAILABLE,java.util.Map.of(buyable[0],expectedPrice))).containsKey(buyable[0]);
        assertThat(deals.listingPromotions(List.of(new DealService.SummaryCandidate(AVAILABLE,MERCHANT,location,expectedPrice)))).containsKey(AVAILABLE);
        var listing=publicCatalog.selectedWithPromotions(MERCHANT,List.of(AVAILABLE)).getFirst();
        assertThat(listing.inStock()).isTrue();
        assertThat(listing.variantId()).isEqualTo(buyable[0]);
        assertThat(listing.locationId()).isEqualTo(location);
        assertThat(listing.priceFrom().amount()).isEqualTo(10000);
        assertThat(listing.promotion().promotionalPrice().amount()).isEqualTo(9000);
        var card=deals.feed(null).offers().getFirst().productCards().getFirst();
        assertThat(card.id()).isEqualTo(AVAILABLE);
        assertThat(card.variantId()).isEqualTo(buyable[0]);
        assertThat(card.locationId()).isEqualTo(location);
        assertThat(card.priceFrom().amount()).isEqualTo(10000);
        assertThat(card.promotion().promotionalPrice().amount()).isEqualTo(9000);
        // Tracked stock depletion must hide the card; restoring explicitly approved test inventory restores it.
        var depleted=adjustments.setStock(MERCHANT,buyable[1],"demo-deplete-"+buyable[1],
                new vn.covie.inventory.api.dto.SetStockRequest(0,"MANUAL_ADJUSTMENT","Fixture depletion",enriched.version()));
        assertThat(deals.feed(null).offers()).isEmpty();
        assertThat(details.get(AVAILABLE,location,null,null,null).variants().getFirst().offer().promotion()).isNull();
        var soldOutListing=publicCatalog.selectedWithPromotions(MERCHANT,List.of(AVAILABLE)).getFirst();
        assertThat(soldOutListing.inStock()).isFalse();
        assertThat(soldOutListing.priceFrom().amount()).isEqualTo(5000);
        assertThat(soldOutListing.promotion()).isNull();
        var restored=adjustments.setStock(MERCHANT,buyable[1],"demo-restore-"+buyable[1],
                new vn.covie.inventory.api.dto.SetStockRequest(12,"MANUAL_ADJUSTMENT","Fixture restore",depleted.version()));
        assertThat(restored.availableQuantity()).isEqualTo(12);
        assertThat(deals.feed(null).offers()).hasSize(1);
        assertThat(details.get(AVAILABLE,location,null,null,null).variants().getFirst().offer().promotion().promotionalPrice()).isEqualTo(card.promotion().promotionalPrice());
        actor(buyer);
        var checkout=new CheckoutPreviewRequest(CheckoutSourceType.DIRECT,null,
                List.of(new CheckoutPreviewRequest.DirectItem(buyable[1],1)),FulfillmentMethod.PICKUP,null,PaymentMethod.COD);
        var quote=previews.preview(checkout);
        assertThat(quote.total()).isEqualTo(9000);
        var manual=new CheckoutPreviewRequest(null,CheckoutSourceType.DIRECT,null,null,null,
                List.of(new CheckoutPreviewRequest.DirectItem(buyable[1],1)),FulfillmentMethod.PICKUP,null,PaymentMethod.COD,"DEMO-VOUCHER");
        assertThatThrownBy(()->previews.preview(manual)).isInstanceOf(ApiException.class);
        var order=commits.commit(buyer,quote.checkoutToken()).id();
        assertThat(db.queryForObject("select reserved_quantity from inventory_balances where location_variant_id=?",Long.class,buyable[1])).isEqualTo(1L);
        assertThat(orders.detail(order).pricing().promotion().itemDiscount()).isEqualTo(1000);
        var stale=previews.preview(checkout);
        actor(seller);
        deals.stop(MERCHANT,first);
        assertThat(deals.feed(null).offers()).isEmpty();
        actor(buyer);
        assertThatThrownBy(()->commits.commit(buyer,stale.checkoutToken())).isInstanceOf(ApiException.class);
        assertThat(previews.preview(checkout).total()).isEqualTo(10000);
        assertThat(orders.detail(order).pricing().promotion().itemDiscount()).isEqualTo(1000);
        assertThat(db.queryForObject("select count(*) from audit_logs where entity_id=? and action in ('MERCHANT_DEAL_LAUNCHED','MERCHANT_DEAL_STOPPED')",Integer.class,first)).isEqualTo(2);

        // Two simultaneous owner launches with distinct codes still cannot overlap.
        actor(seller);
        var a=draft(MERCHANT,"DEMO-RACE-A",10L); var b=draft(MERCHANT,"DEMO-RACE-B",10L);
        var latch=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()){
            java.util.concurrent.Callable<UUID> tryA=()->{latch.await();try{return deals.launch(MERCHANT,request(a,DealService.Kind.SALE,AVAILABLE,clock.now()));}catch(ApiException e){return null;}};
            java.util.concurrent.Callable<UUID> tryB=()->{latch.await();try{return deals.launch(MERCHANT,request(b,DealService.Kind.SALE,AVAILABLE,clock.now()));}catch(ApiException e){return null;}};
            var fa=pool.submit(tryA);var fb=pool.submit(tryB);latch.countDown();
            UUID one=fa.get(30,java.util.concurrent.TimeUnit.SECONDS),two=fb.get(30,java.util.concurrent.TimeUnit.SECONDS);
            assertThat((one!=null) ^ (two!=null)).isTrue();
            UUID current=one!=null?one:two;
            // A legitimately launched sale remains stoppable even after expiry and stock loss.
            var expired=clock.now();
            db.update("update merchant_deals set starts_at=?,ends_at=? where id=?",Timestamp.from(expired.minusSeconds(60)),Timestamp.from(expired.minusSeconds(1)),current);
            db.update("update location_variants set is_available=false where id=?",buyable[1]);
            assertThat(deals.dashboard(MERCHANT).deals()).anyMatch(d->d.id().equals(current)&&d.state().equals("ENDED"));
            deals.stop(MERCHANT,current);
        }catch(Exception failure){throw new AssertionError("Concurrent launch was not safely serialized",failure);}
        assertThat(deals.feed(null).offers()).isEmpty();
    }
    private void actor(UUID user){when(actors.currentActor()).thenReturn(new CurrentActor(user,Set.of(SystemRole.USER),UUID.randomUUID()));}
    private UUID user(){
        UUID id=UUID.randomUUID();
        db.update("insert into users(id,display_name,account_status,created_at,updated_at,version) values (?,?,'ACTIVE',now(),now(),0)",id,"test "+id);
        return id;
    }
    private UUID merchant(UUID merchant,UUID seller){
        UUID location=UUID.randomUUID();
        db.update("insert into merchant_profiles(id,name,slug,merchant_status,moderation_status,created_at,updated_at,version) values (?,? ,?,'ACTIVE','APPROVED',now(),now(),0)",merchant,"Sandbox owner","demo-"+merchant);
        db.update("insert into merchant_memberships(id,merchant_profile_id,user_id,role,membership_status,joined_at,created_at,version) values (?,?,?,'OWNER','ACTIVE',now(),now(),0)",UUID.randomUUID(),merchant,seller);
        db.update("insert into merchant_locations(id,merchant_profile_id,name,address_text,geo_point,pin_source,timezone,location_status,pickup_enabled,seller_delivery_enabled,service_enabled,minimum_delivery_order,currency_code,created_at,updated_at,version) values (?,?,?,?,"+
                "ST_GeogFromText('SRID=4326;POINT(106.7 10.8)'),'GPS','Asia/Ho_Chi_Minh','ACTIVE',true,false,false,0,'VND',now(),now(),0)",location,merchant,"Demo branch","Fixture address");
        return location;
    }
    private UUID[] item(UUID merchant,UUID location,UUID id,boolean available){
        UUID category=UUID.randomUUID(),variant=UUID.randomUUID(),offer=UUID.randomUUID();
        db.update("insert into categories(id,name,slug,catalog_type,status,sort_order,version) values (?,?,?,'PRODUCT','ACTIVE',0,0)",category,"Sandbox product","test-"+category);
        db.update("insert into catalog_items(id,merchant_profile_id,item_type,listing_kind,primary_category_id,name,slug,listing_status,moderation_status,created_at,updated_at,version) values (?,?,'PRODUCT','STANDARD',?,?,?,'ACTIVE','APPROVED',now(),now(),0)",id,merchant,category,"Fixture product","test-"+id);
        db.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,sort_order,created_at,updated_at,version) values (?,?,'Variant',true,'ACTIVE',0,now(),now(),0)",variant,id);
        boolean tracked=id.equals(AVAILABLE)||!available;
        db.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,10000,'VND',true,?,now(),now(),0)",offer,location,variant,tracked?"TRACKED":"UNTRACKED");
        if(tracked)db.update("insert into inventory_balances(location_variant_id,stock_on_hand,reserved_quantity,updated_at,version) values (?,0,0,now(),0)",offer);
        return new UUID[]{variant,offer};
    }
    private MerchantPromotionDraftService.PromotionDraftResponse draft(UUID merchant,String code,long percent){
        return drafts.create(merchant,new MerchantPromotionDraftService.PromotionDraftRequest(
                code,"DEMO - sản phẩm thử nghiệm",null,"PERCENT",percent,0L,null,null,null));
    }
    private DealService.Launch request(MerchantPromotionDraftService.PromotionDraftResponse draft,DealService.Kind kind,UUID item,Instant now){
        return new DealService.Launch(draft.id(),draft.version(),kind,null,now.plusSeconds(3600),1,List.of(item));
    }
}
