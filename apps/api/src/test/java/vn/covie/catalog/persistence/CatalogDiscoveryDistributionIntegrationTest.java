package vn.covie.catalog.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.ZoneId;
import java.util.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.catalog.api.dto.discovery.CatalogDiscoveryQuery;
import vn.covie.catalog.api.dto.discovery.CatalogSort;
import vn.covie.catalog.model.*;
import vn.covie.location.application.*;
import vn.covie.merchants.model.*;
import vn.covie.merchants.persistence.*;
import vn.covie.support.PostgresIntegrationTest;

/** Disposable PostgreSQL fixtures only: these scenarios never create or use customer interactions. */
@Transactional
class CatalogDiscoveryDistributionIntegrationTest extends PostgresIntegrationTest {
    static final Instant ANCHOR = Instant.parse("2026-01-20T00:00:00Z");
    static final double LAT = 10.001937, LNG = 106.001937;
    static final LocationContext CTX = new LocationContext(LocationResolutionSource.COORDINATES,
            new GeoPointFactory().point(LAT,LNG), null, null, ZoneId.of("Asia/Ho_Chi_Minh"));
    @Autowired JdbcTemplate db;
    @Autowired DataSource ds;
    @Autowired vn.covie.engagement.api.ShoppingController shopping;
    @Autowired CatalogDiscoveryRepository repo;
    @Autowired CategoryRepository categories;
    @Autowired MerchantProfileRepository merchants;
    @Autowired MerchantLocationRepository locations;
    record Fixture(UUID tech, UUID techChild, UUID largestSeller) {}
    static CatalogDiscoveryQuery query(CatalogSort sort, UUID category) {
        return new CatalogDiscoveryQuery(null,null,null,category,LAT,LNG,null,100,false,false,null,null,sort,24,null);
    }
    UUID cat(UUID parent) {
        UUID id=UUID.randomUUID();
        return categories.saveAndFlush(CategoryEntity.create(id,parent,"Lane","lane-"+id,CategoryCatalogType.BOTH,CategoryStatus.ACTIVE,0)).getId();
    }
    Fixture seed(int count) {
        // Eight out of nine items from one seller across two leaves under one root and
        // one identical recent timestamp. Put the other sellers/types in older supply.
        UUID[] merchant = new UUID[3], loc = new UUID[3], roots=new UUID[4];
        for(int j=0;j<roots.length;j++) roots[j]=cat(null);
        UUID techLeft=cat(roots[0]), techRight=cat(roots[0]);
        for(int j=0;j<merchant.length;j++) {
            UUID id=UUID.randomUUID(); merchant[j]=merchants.saveAndFlush(
                    MerchantProfileEntity.create(id,"Seller","seller-"+id,ANCHOR)).getId();
            loc[j]=locations.saveAndFlush(MerchantLocationEntity.create(UUID.randomUUID(),id,"Shop","Shop",LAT,LNG,ANCHOR)).getId();
            db.update("update merchant_locations set service_enabled=true where id=?",loc[j]);
        }
        db.execute("create temporary table distribution_fixture(i int, id uuid primary key, v uuid, o uuid, cat uuid, merchant uuid, loc uuid, lane int, item_type text, kind text, stamp timestamptz) on commit drop");
        db.update("""
                insert into distribution_fixture
                select i,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),
                    case when i%9<>0 then case when i%2=0 then ?::uuid else ?::uuid end
                         when i%27=0 then ?::uuid when i%27=9 then ?::uuid else ?::uuid end,
                    case when i%9<>0 then ?::uuid when i%2=0 then ?::uuid else ?::uuid end,
                    case when i%9<>0 then ?::uuid when i%2=0 then ?::uuid else ?::uuid end,
                    case when i%9<>0 then 0 else 1+(i/9)%3 end,
                    case when i%27=0 then 'SERVICE' else 'PRODUCT' end,
                    case when i%27=9 then 'RESALE' else 'STANDARD' end,
                    case when i%9<>0 then timestamptz '2026-01-19 00:00Z' else timestamptz '2025-03-01 00:00Z' end
                from generate_series(1,?) i
                """,techLeft,techRight,roots[1],roots[2],roots[3],merchant[0],merchant[1],merchant[2],loc[0],loc[1],loc[2],count);
        db.update("""
                insert into catalog_items(id,merchant_profile_id,item_type,listing_kind,primary_category_id,name,slug,listing_status,moderation_status,created_at,updated_at)
                select id,merchant,item_type,kind,cat,'Discovery '||i,'discover-'||id,'ACTIVE','NOT_REQUIRED',stamp,stamp from distribution_fixture
                """);
        db.update("""
                insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,created_at,updated_at)
                select v,id,'Normal',true,'ACTIVE',stamp,stamp from distribution_fixture
                """);
        db.update("""
                insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at)
                select o,loc,v,10000+i,'VND',true,'UNTRACKED',stamp,stamp from distribution_fixture
                """);
        return new Fixture(roots[0],techLeft,merchant[0]);
    }
    static List<UUID> ids(CatalogDiscoveryRepository.NumberedRows rows) {
        return rows.rows().stream().map(CatalogDiscoveryRepository.Row::itemId).toList();
    }
    @Test void diversifiesAtTheTaxonomyRootRatherThanPerLeafAndRetainsAnExactOrder() {
        var f=seed(181);
        var discover=query(CatalogSort.DISCOVERY,null);
        var first=repo.findNumbered(discover,CTX,1,ANCHOR,ANCHOR);
        var newest=repo.findNumbered(query(CatalogSort.NEWEST,null),CTX,1,ANCHOR);
        assertThat(newest.rows()).allSatisfy(r->assertThat(r.merchantId()).isEqualTo(f.largestSeller()));
        assertThat(first.rows().subList(0,4).stream().map(r->db.queryForObject(
                "select lane from distribution_fixture where id=?",Integer.class,r.itemId())).distinct().count()).isEqualTo(4);
        assertThat(first.rows()).extracting(CatalogDiscoveryRepository.Row::itemType).contains(CatalogItemType.SERVICE);
        assertThat(first.rows()).extracting(CatalogDiscoveryRepository.Row::listingKind).contains(ListingKind.RESALE);
        assertThat(first.rows().stream().map(r->r.merchantId()).distinct()).hasSize(3);
        assertThat(ids(repo.findNumbered(discover,CTX,1,ANCHOR))).isEqualTo(ids(first));
        List<UUID> observed = new ArrayList<>();
        for(int i=1; i<=8; i++) {
            var page=repo.findNumbered(discover,CTX,i,ANCHOR);
            assertThat(page.totalItems()).isEqualTo(181);
            observed.addAll(ids(page));
        }
        assertThat(observed).hasSize(181).doesNotHaveDuplicates();
        assertThat(repo.findNumbered(query(CatalogSort.DISCOVERY,f.tech()),CTX,1,ANCHOR).totalItems()).isEqualTo(161);
        var nested=repo.findNumbered(query(CatalogSort.DISCOVERY,f.tech()),CTX,1,ANCHOR);
        assertThat(nested.rows().subList(0,2).stream().map(r->db.queryForObject(
                "select cat from distribution_fixture where id=?",UUID.class,r.itemId())).distinct().count()).isEqualTo(2);
        var oneLeaf=repo.findNumbered(query(CatalogSort.DISCOVERY,f.techChild()),CTX,1,ANCHOR);
        assertThat(oneLeaf.rows()).allSatisfy(r->assertThat(r.merchantId()).isEqualTo(f.largestSeller()));
        // Insert a new burst item after page one was seen; same pinned traversal must not move.
        UUID late=UUID.randomUUID(), lateVariant=UUID.randomUUID();
        var born=java.sql.Timestamp.from(ANCHOR.plusSeconds(1));
        db.update("""
                insert into catalog_items(id,merchant_profile_id,item_type,listing_kind,primary_category_id,name,slug,listing_status,moderation_status,created_at,updated_at)
                select ?,merchant,item_type,kind,cat,'Later upload',?,'ACTIVE','NOT_REQUIRED',?,? from distribution_fixture where i=1
                """,late,"late-"+late,born,born);
        db.update("insert into variants(id,catalog_item_id,variant_name,is_default,variant_status,created_at,updated_at) values (?,?,'Default',true,'ACTIVE',?,?)",lateVariant,late,born,born);
        db.update("""
                insert into location_variants(id,merchant_location_id,variant_id,price,currency_code,is_available,inventory_mode,created_at,updated_at)
                select gen_random_uuid(),loc,?,15000,'VND',true,'UNTRACKED',?,? from distribution_fixture where i=1
                """,lateVariant,born,born);
        var pageWithoutLate=repo.findNumbered(discover,CTX,1,ANCHOR.plusSeconds(2),ANCHOR);
        assertThat(pageWithoutLate.totalItems()).isEqualTo(181);
        assertThat(ids(pageWithoutLate)).isEqualTo(ids(first));
        List<UUID> afterInsert = new ArrayList<>();
        for(int i=1;i<=8;i++) afterInsert.addAll(ids(repo.findNumbered(discover,CTX,i,ANCHOR.plusSeconds(2),ANCHOR)));
        assertThat(afterInsert).containsExactlyElementsOf(observed);
        assertThat(repo.findNumbered(discover,CTX,1,ANCHOR.plusSeconds(2),ANCHOR.plusSeconds(2)).totalItems()).isEqualTo(182);
        UUID source = observed.getFirst();
        var suggestions=shopping.suggestions(source);
        assertThat(suggestions).isNotEmpty();
        assertThat(suggestions.stream().map(c->c.id())).doesNotContain(source).doesNotHaveDuplicates();
        assertThat(suggestions.stream().map(c->c.reason())).allMatch(reason->Set.of("SHOP","RELATED").contains(reason));
        assertThat(suggestions).allSatisfy(c->assertThat(c.inStock()).isTrue());
        UUID firstId=observed.getFirst();
        db.update("update location_variants set inventory_mode='TRACKED' where variant_id in (select id from variants where catalog_item_id=?)",firstId);
        assertThat(ids(repo.findNumbered(discover,CTX,8,ANCHOR))).endsWith(firstId);
        db.update("update catalog_items set listing_status='PAUSED' where id=?",firstId);
        assertThat(repo.findNumbered(discover,CTX,1,ANCHOR).totalItems()).isEqualTo(180);
        assertThat(repo.findNumbered(query(CatalogSort.DISCOVERY,cat(null)),CTX,42,ANCHOR).rows()).isEmpty();
    }

    @Test void sameLeafBatchLeavesRoomForOlderAvailableListingsButNeverCreatesHoles() {
        var f=seed(181);
        // Only this leaf/seller/product kind. All items are initially new, so it fills naturally.
        var onlyLeaf=query(CatalogSort.DISCOVERY,f.techChild());
        var original=repo.findNumbered(onlyLeaf,CTX,1,ANCHOR);
        assertThat(original.rows()).hasSize(24);
        var older=db.queryForList("select id from distribution_fixture where cat=? order by i limit 2",UUID.class,f.techChild());
        for(UUID id:older) db.update("update catalog_items set created_at=timestamptz '2025-03-01T00:00Z' where id=?",id);
        var ranked=repo.findNumbered(onlyLeaf,CTX,1,ANCHOR);
        var visible=ids(ranked);
        assertThat(visible).hasSize(24).doesNotHaveDuplicates();
        assertThat(List.of(visible.get(3),visible.get(7))).containsExactlyInAnyOrderElementsOf(older);
        assertThat(visible.subList(8,24)).doesNotContainAnyElementsOf(older);
        assertThat(repo.findNumbered(query(CatalogSort.NEWEST,f.techChild()),CTX,1,ANCHOR).rows())
                .allSatisfy(row->assertThat(older).doesNotContain(row.itemId()));
        db.update("update catalog_items set created_at=timestamptz '2025-03-01T00:00Z' where primary_category_id=?",f.techChild());
        var matureOnly=repo.findNumbered(onlyLeaf,CTX,1,ANCHOR);
        assertThat(matureOnly.rows()).hasSize(24);
        assertThat(ids(matureOnly)).containsExactlyElementsOf(ids(repo.findNumbered(onlyLeaf,CTX,1,ANCHOR)));
    }

    private static class Capture extends NamedParameterJdbcTemplate {
        String sql; SqlParameterSource params;
        Capture(DataSource ds){super(ds);}
        @Override public <T> T query(String sql, SqlParameterSource params, ResultSetExtractor<T> extractor) {
            this.sql=sql;this.params=params;return super.query(sql,params,extractor);
        }
    }
    @Test @EnabledIfSystemProperty(named="covie.ranking.bench",matches="true") void bench1k() { bench(1000); }
    @Test @EnabledIfSystemProperty(named="covie.ranking.bench",matches="true") void bench10k() { bench(10000); }
    void bench(int n) {
        seed(n);
        for(String name:List.of("catalog_items","variants","location_variants","merchant_locations","categories","merchant_profiles")) db.execute("analyze "+name);
        var capture=new Capture(ds); var testRepo=new JdbcCatalogDiscoveryRepository(capture);
        var plans=new NamedParameterJdbcTemplate(ds);
        for(var sort:List.of(CatalogSort.NEWEST,CatalogSort.DISCOVERY)) {
            assertThat(testRepo.findNumbered(query(sort,null),CTX,1,ANCHOR).totalItems()).isEqualTo(n);
            var exec=new ArrayList<Double>(); int temp=0;
            for(int i=0;i<4;i++){
                var plan=plans.queryForObject("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) "+capture.sql,capture.params,String.class);
                try {
                    var node=new com.fasterxml.jackson.databind.ObjectMapper().readTree(plan).get(0);
                    if(i>0) exec.add(node.get("Execution Time").asDouble());
                    temp=Math.max(temp,node.get("Plan").path("Temp Written Blocks").asInt());
                } catch(Exception ex) { throw new IllegalStateException(ex); }
            }
            Collections.sort(exec);
            System.out.printf(java.util.Locale.ROOT,"Catalog ranking PG actual: items=%d sort=%s median=%.2fms temp-written-blocks=%d%n",n,sort,exec.get(1),temp);
        }
    }
}
