package vn.covie.catalog.api;

import java.sql.Types;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.web.bind.annotation.*;
import vn.covie.location.application.LocationContextResolver;
import vn.covie.settings.application.SystemSettingContext;
import vn.covie.settings.application.SystemSettingResolver;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1/catalog")
public class NearbyController {
    private final NamedParameterJdbcTemplate jdbc;
    private final LocationContextResolver locations;
    private final SystemSettingResolver settings;
    private final AppClock clock;

    public NearbyController(NamedParameterJdbcTemplate jdbc, LocationContextResolver locations,
            SystemSettingResolver settings, AppClock clock) {
        this.jdbc = jdbc;
        this.locations = locations;
        this.settings = settings;
        this.clock = clock;
    }

    public record NearbyHit(UUID id, String kind, String name, Long price, UUID imageId,
            UUID merchantId, String merchant, UUID branchId, String branch, String address,
            double lat, double lng, long meters, Boolean open, boolean delivers, boolean suggestion, Boolean inStock) {}

    @GetMapping("/nearby")
    public List<NearbyHit> nearby(@RequestParam(required=false) Double lat, @RequestParam(required=false) Double lng,
            @RequestParam(required=false) UUID addressId, @RequestParam(defaultValue="") String q,
            @RequestParam(defaultValue="10000") int radiusMeters, @RequestParam(defaultValue="false") boolean openNow,
            @RequestParam(defaultValue="false") boolean delivery, @RequestParam(defaultValue="24") int limit) {
        if (radiusMeters < 100 || radiusMeters > 50000 || limit < 1 || limit > 60 || q.length() > 120)
            throw new ApiException(ErrorCode.CATALOG_FILTER_INVALID, HttpStatus.UNPROCESSABLE_ENTITY, "Bộ lọc không hợp lệ.");
        var context = locations.resolveForDiscovery(lat, lng, addressId);
        var params = new MapSqlParameterSource("lat", context.point().getY()).addValue("lng", context.point().getX())
                .addValue("area", context.locationAreaId(), Types.OTHER).addValue("q", q.strip().replaceAll("\\s+", " "))
                .addValue("radius", radiusMeters).addValue("openNow", openNow).addValue("delivery", delivery)
                .addValue("limit", limit).addValue("now", clock.now().atOffset(ZoneOffset.UTC))
                .addValue("enforced", settings.bool("billing.enforcement_enabled", SystemSettingContext.globalOnly()));
        return jdbc.query(SEARCH, params, (r, i) -> new NearbyHit(r.getObject("id", UUID.class), r.getString("kind"),
                r.getString("name"), r.getObject("price", Long.class), r.getObject("image_id", UUID.class),
                r.getObject("merchant_id", UUID.class), r.getString("merchant"), r.getObject("branch_id", UUID.class),
                r.getString("branch"), r.getString("address_text"), r.getDouble("lat"), r.getDouble("lng"),
                r.getLong("meters"), r.getObject("is_open", Boolean.class), r.getBoolean("delivers"),
                r.getBoolean("suggestion"), r.getObject("in_stock", Boolean.class)));
    }

    // Resolve existing filters on the same branch before preferring the nearest buyable offer.
    // Preserve sold-out hits and search relevance (including explicit branch-name matches).
    private static final String SEARCH = """
        with origin as (
          select st_setsrid(st_makepoint(:lng,:lat),4326)::geography point, lower(unaccent(:q)) term
        ), branches as (
          select ml.id branch_id, mp.id merchant_id, mp.name merchant, ml.name branch, ml.address_text,
            st_y(ml.geo_point::geometry) lat, st_x(ml.geo_point::geometry) lng,
            round(st_distance(ml.geo_point,o.point))::bigint meters, o.term,
            case when ex.n>0 then ex.active else regular.active end is_open, ml.service_enabled,
            ml.seller_delivery_enabled and exists (
              select 1 from shipping_policies sp where sp.merchant_location_id=ml.id and sp.policy_status='ACTIVE'
            ) and exists (
              select 1 from delivery_coverages dc where dc.merchant_location_id=ml.id
                and dc.coverage_type='PRODUCT_DELIVERY' and dc.coverage_status='ACTIVE'
                and ((dc.radius_enabled and st_dwithin(ml.geo_point,o.point,dc.radius_meters))
                  or (dc.area_enabled and exists (select 1 from delivery_coverage_areas a
                      where a.delivery_coverage_id=dc.id and a.location_area_id=cast(:area as uuid))))
            ) delivers
          from merchant_locations ml join merchant_profiles mp on mp.id=ml.merchant_profile_id
          cross join origin o
          cross join lateral (select timezone(ml.timezone,cast(:now as timestamptz)) local_now) t
          cross join lateral (
            select count(*) n, not bool_or(is_closed) and bool_or(t.local_now::time>=open_time
              and t.local_now::time<close_time) active from merchant_location_hour_exceptions
            where merchant_location_id=ml.id and operation_type='SHOP' and local_date=t.local_now::date
          ) ex
          cross join lateral (
            select bool_or(not is_closed and t.local_now::time>=open_time and t.local_now::time<close_time) active
            from merchant_location_hours where merchant_location_id=ml.id and operation_type='SHOP'
              and day_of_week=extract(isodow from t.local_now)
          ) regular
          where ml.deleted_at is null and ml.location_status='ACTIVE' and mp.deleted_at is null
            and mp.merchant_status='ACTIVE' and mp.moderation_status in ('APPROVED','NOT_REQUIRED')
            and st_dwithin(ml.geo_point,o.point,:radius)
            and (not :enforced or exists (select 1 from billing_entitlement_grants g
              where g.merchant_id=mp.id and g.revoked_at is null and g.valid_from<=:now and g.valid_until>:now))
        ), eligible as (
          select * from branches where (not :openNow or is_open) and (not :delivery or delivers)
        ), branch_offers as (
          select ci.id, ci.item_type::text kind, ci.name, lv.price, e.branch_id,
            (case when ci.item_type = 'SERVICE' then e.service_enabled and lv.inventory_mode is null
                                  when ci.item_type = 'PRODUCT' then coalesce(lv.inventory_mode = 'UNTRACKED' or
                                    (lv.inventory_mode = 'TRACKED' and coalesce(ib.stock_on_hand - ib.reserved_quantity, 0) > 0), false)
                                  else false end) in_stock
          from eligible e join location_variants lv on lv.merchant_location_id=e.branch_id
            and lv.deleted_at is null and lv.is_available
          join variants v on v.id=lv.variant_id and v.deleted_at is null and v.variant_status='ACTIVE'
          join catalog_items ci on ci.id=v.catalog_item_id and ci.merchant_profile_id=e.merchant_id
          left join inventory_balances ib on ib.location_variant_id=lv.id
          where ci.deleted_at is null and ci.listing_status='ACTIVE' and ci.moderation_status in ('APPROVED','NOT_REQUIRED')
            and (not :delivery or ci.item_type='PRODUCT')
          ), offers as (
          select id, kind, name, coalesce(min(price) filter (where in_stock), min(price))::bigint price,
                 branch_id, bool_or(in_stock) in_stock
          from branch_offers group by id,kind,name,branch_id
        ), inventory as (
          select * from offers union all
          select e.merchant_id,'SHOP',e.merchant,null::bigint,e.branch_id,null::boolean from eligible e
          where not :delivery or exists (select 1 from offers x where x.branch_id=e.branch_id)
        ), candidates as (
          select i.id,i.kind,i.name,i.price,i.in_stock,e.*, lower(unaccent(i.name)) label,
            lower(unaccent(e.merchant||' '||e.branch)) shop_label
          from inventory i join eligible e using(branch_id)
        ), scores as (
          select *, case when term='' then 1 when label=term then 5 when starts_with(label,term) then 4
            when strpos(label,term)>0 then 3 when strpos(shop_label,term)>0 then 2 else 0 end score,
            case when length(term)>=3 then word_similarity(term,label) else 0 end similarity
          from candidates
        ), distinct_hits as (
          select distinct on (kind,id,case when kind='SHOP' then branch_id end) *
          from scores where score>0 or similarity>=0.42
          order by kind,id,case when kind='SHOP' then branch_id end,score desc,in_stock desc nulls last,meters,branch_id
        ), ranked as (
          select *,score=0 suggestion, row_number() over(partition by kind,score=0
            order by score desc,case when score=0 then similarity end desc,meters,id,branch_id) pos
          from distinct_hits
        )
        select r.*, (select ma.id from catalog_item_media cm join media_assets ma on ma.id=cm.media_asset_id
          where r.kind<>'SHOP' and cm.catalog_item_id=r.id and ma.media_status='READY'
            and ma.deleted_at is null and ma.upload_purpose='CATALOG_IMAGE'
          order by cm.is_primary desc,cm.sort_order,ma.id limit 1) image_id
        from ranked r where (not suggestion and pos<=:limit) or (suggestion and pos<=2)
        order by suggestion, score desc,case when suggestion then similarity end desc,meters,id,branch_id
        """;
}
