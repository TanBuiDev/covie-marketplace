package vn.covie.promotions;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.support.PostgresIntegrationTest;

/**
 * Opt-in local visual QA. Creates only clearly marked synthetic campaigns inside
 * the disposable PostGIS container owned by PostgresIntegrationTest. Never run
 * against a configured application database and never use this data as live offers.
 *
 * mvnw -Dtest=LocalPromotionPreviewTest -Dcovie.test.promotions-preview=true test
 */
@EnabledIfSystemProperty(named="covie.test.promotions-preview",matches="true")
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
        "server.address=127.0.0.1","covie.growth.sandbox=true",
        "covie.outbox.max-events-per-poll=0","covie.retention.enabled=false"})
class LocalPromotionPreviewTest extends PostgresIntegrationTest {
    @Autowired JdbcTemplate jdbc;
    @LocalServerPort int port;
    @Test void showDemoOffers() throws Exception {
        // The DB is injected by PostgresIntegrationTest; refuse any other DB name too.
        if (!"covie_test".equals(jdbc.queryForObject("select current_database()",String.class)))
            throw new IllegalStateException("Disposable test DB required");
        UUID seller=UUID.randomUUID(),merchant=UUID.randomUUID(),location=UUID.randomUUID(),category=UUID.randomUUID();
        var now=Instant.now();
        var ts=Timestamp.from(now);
        jdbc.update("insert into users(id,display_name,account_status,created_at,updated_at,version) values (?,?,'ACTIVE',?,?,0)",
                seller,"Demo promotion seller",ts,ts);
        jdbc.update("insert into merchant_profiles(id,name,slug,merchant_status,moderation_status,created_at,updated_at,version) values (?,?,?,'ACTIVE','APPROVED',?,?,0)",
                merchant,"Cửa hàng Chợ Xanh (DEMO)","promo-demo-shop",ts,ts);
        jdbc.update("insert into merchant_locations(id,merchant_profile_id,name,address_text,geo_point,pin_source,timezone,location_status,pickup_enabled,seller_delivery_enabled,service_enabled,minimum_delivery_order,currency_code,created_at,updated_at,version) values (?,?,?,?,"+
                "ST_GeogFromText('SRID=4326;POINT(106.705 10.805)'),'GPS','Asia/Ho_Chi_Minh','ACTIVE',true,false,false,0,'VND',?,?,0)",
                location,merchant,"Chi nhánh thử nghiệm","TP.HCM (DEMO)",ts,ts);
        jdbc.update("insert into categories(id,name,slug,catalog_type,status,sort_order,version) values (?,?,?,'PRODUCT','ACTIVE',0,0)",
                category,"Nông sản (DEMO)","promo-demo-farm");
        // Existing UI fixture product names: scripts/seed-ui-fixture.ps1.
        seed(seller,merchant,location,category,"Rau củ theo mùa","demo-rau-cu-theo-mua","Gói 500 g",40000,15,"DEMO-RAU",now);
        seed(seller,merchant,location,category,"Trái cây địa phương","demo-trai-cay-dia-phuong","Hộp 500 g",85000,20,"DEMO-TRAI-CAY",now);
        seed(seller,merchant,location,category,"Gạo hữu cơ","demo-gao-huu-co","Túi 1 kg",60000,10,"DEMO-GAO",now);
        var dir=Path.of("target","promotion-preview");
        Files.createDirectories(dir);
        Files.deleteIfExists(dir.resolve("done"));
        Files.writeString(dir.resolve("ready.txt"),"http://127.0.0.1:"+port+"\n"+merchant);
        long deadline=System.nanoTime()+Duration.ofMinutes(5).toNanos();
        while(System.nanoTime()<deadline && !Files.exists(dir.resolve("done"))) Thread.sleep(1000);
    }

    private void seed(UUID seller,UUID merchant,UUID location,UUID category,String name,String slug,String size,
                      long price,int percent,String code,Instant now) {
        UUID item=UUID.randomUUID(),variant=UUID.randomUUID(),offer=UUID.randomUUID(),deal=UUID.randomUUID();
        Timestamp ts=Timestamp.from(now);
        jdbc.update("insert into catalog_items(id,merchant_profile_id,item_type,listing_kind,primary_category_id,name,slug,description,listing_status,moderation_status,created_at,updated_at,version) values (?,?,'PRODUCT','STANDARD',?,?,?,?,'ACTIVE','APPROVED',?,?,0)",
                item,merchant,category,name,slug,"Dữ liệu thử nghiệm (không phải hàng đang bán thật)",ts,ts);
        jdbc.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,sort_order,created_at,updated_at,version) values (?,?,?,true,'ACTIVE',0,?,?,0)",
                variant,item,size,ts,ts);
        jdbc.update("insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at,version) values (?,?,?,?,'VND',true,'UNTRACKED',?,?,0)",
                offer,location,variant,price,ts,ts);
        jdbc.update("insert into merchant_deals(id,merchant_id,code,title,kind,discount_type,discount_value,minimum,min_quantity,item_ids,starts_at,ends_at,created_at,created_by) values (?,?,?,?,'SALE','PERCENT',?,0,1,?::uuid[],?,?,?,?)",
                deal,merchant,code,"DEMO — Ưu đãi "+name,percent,"{"+item+"}",Timestamp.from(now.minusSeconds(60)),Timestamp.from(now.plusSeconds(7200)),ts,seller);
    }
}
