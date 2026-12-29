package vn.covie.catalog.persistence;

import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.covie.catalog.model.*;
import vn.covie.merchants.model.*;
import vn.covie.merchants.persistence.*;

/** Skewed supply only, no orders, reviews or other customer signals; caller controls transaction. */
record CatalogDistributionSeed(JdbcTemplate db, CategoryRepository categories,
        MerchantProfileRepository merchants, MerchantLocationRepository locations) {
    static final Instant ANCHOR = Instant.parse("2026-01-20T00:00:00Z");
    static final double LAT = 10.001937, LNG = 106.001937;
    record Fixture(UUID tech, UUID techChild, UUID largestSeller) {}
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
                select o,loc,v,10000+i,'VND',true,case when item_type='PRODUCT' then 'UNTRACKED' end,stamp,stamp
                from distribution_fixture
                """);
        return new Fixture(roots[0],techLeft,merchant[0]);
    }
}
