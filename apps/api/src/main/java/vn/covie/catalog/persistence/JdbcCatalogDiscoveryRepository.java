package vn.covie.catalog.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.beans.factory.annotation.Autowired;
import vn.covie.settings.application.SystemSettingResolver;
import vn.covie.settings.application.SystemSettingContext;

import vn.covie.catalog.api.dto.discovery.CatalogCursor;
import vn.covie.catalog.api.dto.discovery.CatalogDiscoveryQuery;
import vn.covie.catalog.api.dto.discovery.CatalogSort;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.ListingKind;
import vn.covie.location.application.LocationContext;

@Repository
public class JdbcCatalogDiscoveryRepository implements CatalogDiscoveryRepository {
    private final NamedParameterJdbcTemplate jdbc;
    private final SystemSettingResolver settings;

    /** Legacy standalone repository tests use this constructor with enforcement OFF. */
    public JdbcCatalogDiscoveryRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
        this.settings = null;
    }

    @Autowired
    public JdbcCatalogDiscoveryRepository(NamedParameterJdbcTemplate jdbc, SystemSettingResolver settings) {
        this.jdbc = jdbc;
        this.settings = settings;
    }

    @Override
    public List<Row> find(CatalogDiscoveryQuery query, LocationContext context, CatalogCursor cursor, Instant now) {
        QueryParts base = eligible(query, context, cursor, now, null);
        var params = base.params().addValue("fetchLimit", query.limit() + 1);
        String order = orderBy(query.sort());
        String sql = base.sql() + ", page_rows as (select * from eligible p " + order
                + " limit :fetchLimit) select p.*, " + MEDIA_COLUMNS
                + " from page_rows p " + MEDIA_JOIN + order;
        return jdbc.query(sql, params, this::map);
    }

    @Override
    public NumberedRows findNumbered(CatalogDiscoveryQuery query, LocationContext context, int page, Instant now, Instant discoveryAsOf) {
        QueryParts base = eligible(query, context, null, now, discoveryAsOf);
        var params = base.params().addValue("pageSize", query.limit())
                .addValue("requestedOffset", ((long) page - 1L) * query.limit());
        // Count and slice the same unique, filtered items in one Postgres snapshot. Media is
        // looked up only for a returned page. The totals row also exists for an empty catalog.
        String sql;
        if (query.sort() == CatalogSort.DISCOVERY) {
            sql = base.sql() + CatalogDiscoveryOrder.numberedSql(query.categoryId() != null, MEDIA_COLUMNS, MEDIA_JOIN);
        } else {
            String order = orderBy(query.sort());
            sql = base.sql() + ", totals as (select count(*) as total_items from eligible), "
                + "page_rows as (select * from eligible p " + order + " limit :pageSize "
                + "offset (select least(:requestedOffset, greatest(total_items-1,0)/:pageSize*:pageSize) from totals)) "
                + "select totals.total_items,p.*, " + MEDIA_COLUMNS
                + " from totals left join page_rows p on true " + MEDIA_JOIN + order;
        }
        return jdbc.query(sql, params, rs -> {
            var rows = new ArrayList<Row>();
            long total = 0;
            while (rs.next()) {
                total = rs.getLong("total_items");
                if (rs.getObject("item_id") != null) rows.add(map(rs, rows.size()));
            }
            return new NumberedRows(List.copyOf(rows), total);
        });
    }

    private static final String MEDIA_COLUMNS = "media.id as primary_media_id, media.mime_type as primary_media_mime_type, "
            + "media.storage_key as primary_media_storage_key";
    private static final String MEDIA_JOIN = """
            left join lateral (
                select ma.id, ma.mime_type, ma.storage_key
                from catalog_item_media cim join media_assets ma on ma.id = cim.media_asset_id
                where cim.catalog_item_id = p.item_id and cim.is_primary and ma.media_status = 'READY' and ma.deleted_at is null
                order by cim.sort_order, ma.id limit 1
            ) media on true
            """;
    private record QueryParts(String sql, MapSqlParameterSource params) {}

    private QueryParts eligible(CatalogDiscoveryQuery query, LocationContext context, CatalogCursor cursor, Instant now, Instant discoveryAsOf) {
        MapSqlParameterSource parameters = new MapSqlParameterSource()
                .addValue("lat", context.point().getY())
                .addValue("lng", context.point().getX())
                .addValue("radiusMeters", query.radiusMeters())
                .addValue("pickup", Boolean.TRUE.equals(query.pickup()))
                .addValue("canServe", Boolean.TRUE.equals(query.canServe()))
                .addValue("openNow", Boolean.TRUE.equals(query.openNow()))
                .addValue("contextAreaId", context.locationAreaId(), Types.OTHER)
                .addValue("now", now.atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
                .addValue("q", normalizedTerm(query.q()), Types.VARCHAR)
                .addValue("billingEnforced", settings != null
                    && settings.bool("billing.enforcement_enabled", SystemSettingContext.globalOnly()));
        parameters.addValue("shippingMode", query.shipping() == null ? null : query.shipping().name(), Types.VARCHAR);

        StringBuilder filters = new StringBuilder();
        if (discoveryAsOf != null) {
            parameters.addValue("discoveryAsOf", discoveryAsOf.atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE);
            filters.append(" and ci.created_at <= :discoveryAsOf");
        }
        if (query.type() != null) {
            filters.append(" and ci.item_type = :type");
            parameters.addValue("type", query.type().name());
        }
        if (query.listingKind() != null) {
            filters.append(" and ci.listing_kind = :listingKind");
            parameters.addValue("listingKind", query.listingKind().name());
        }
        if (query.categoryId() != null) {
            filters.append(' ');
            filters.append("""
                and ci.primary_category_id in (
                    with recursive selected_categories(id) as (
                        select id from categories
                        where id = :categoryId and status = 'ACTIVE' and deleted_at is null
                        union
                        select child.id from categories child
                        join selected_categories parent on child.parent_id = parent.id
                        where child.status = 'ACTIVE' and child.deleted_at is null
                    ) select id from selected_categories
                )
                """);
            parameters.addValue("categoryId", query.categoryId());
        }
        if (query.minPrice() != null) {
            filters.append(" and rp.min_price >= :minPrice");
            parameters.addValue("minPrice", query.minPrice());
        }
        if (query.maxPrice() != null) {
            filters.append(" and rp.min_price <= :maxPrice");
            parameters.addValue("maxPrice", query.maxPrice());
        }
        appendCursorPredicate(filters, parameters, query.sort(), cursor);

        String sql = """
                with recursive candidate_locations as (
                    select ml.id, ml.merchant_profile_id, ml.name, ml.address_text, ml.timezone, ml.currency_code,
                           ml.geo_point, ml.pickup_enabled, ml.seller_delivery_enabled, ml.service_enabled,
                           st_distance(ml.geo_point, st_setsrid(st_makepoint(:lng, :lat), 4326)::geography)::bigint as distance_meters
                    from merchant_locations ml
                    join merchant_profiles mp on mp.id = ml.merchant_profile_id
                    where ml.location_status = 'ACTIVE' and ml.deleted_at is null
                      and mp.merchant_status = 'ACTIVE' and mp.moderation_status in ('NOT_REQUIRED', 'APPROVED') and mp.deleted_at is null
                      and (:billingEnforced = false or exists (
                          select 1 from billing_entitlement_grants grant_row
                          where grant_row.merchant_id = mp.id
                            and grant_row.revoked_at is null
                            and grant_row.valid_from <= cast(:now as timestamptz)
                            and grant_row.valid_until > cast(:now as timestamptz)
                      ))
                      and st_dwithin(ml.geo_point, st_setsrid(st_makepoint(:lng, :lat), 4326)::geography, :radiusMeters)
                      and (:pickup = false or ml.pickup_enabled)
                      and (:shippingMode is null or exists (
                            select 1 from shipping_policies sp
                            where sp.merchant_location_id = ml.id and sp.policy_status = 'ACTIVE'
                              and sp.mode = :shippingMode
                          ))
                      and (:openNow = false or (
                            not exists (
                                select 1 from merchant_location_hour_exceptions e
                                where e.merchant_location_id = ml.id
                                  and e.operation_type = 'SHOP'
                                  and e.local_date = timezone(ml.timezone, cast(:now as timestamptz))::date
                            )
                            and exists (
                                select 1 from merchant_location_hours h
                                where h.merchant_location_id = ml.id and h.operation_type = 'SHOP'
                                  and h.day_of_week = extract(isodow from timezone(ml.timezone, cast(:now as timestamptz)))
                                  and not h.is_closed
                                  and timezone(ml.timezone, cast(:now as timestamptz))::time >= h.open_time
                                  and timezone(ml.timezone, cast(:now as timestamptz))::time < h.close_time
                            )
                          ) or (
                            not exists (
                                select 1 from merchant_location_hour_exceptions e
                                where e.merchant_location_id = ml.id and e.operation_type = 'SHOP'
                                  and e.local_date = timezone(ml.timezone, cast(:now as timestamptz))::date
                                  and e.is_closed
                            )
                            and exists (
                                select 1 from merchant_location_hour_exceptions e
                                where e.merchant_location_id = ml.id and e.operation_type = 'SHOP'
                                  and e.local_date = timezone(ml.timezone, cast(:now as timestamptz))::date
                                  and not e.is_closed
                                  and timezone(ml.timezone, cast(:now as timestamptz))::time >= e.open_time
                                  and timezone(ml.timezone, cast(:now as timestamptz))::time < e.close_time
                            )
                          ))
                ), resolved as (
                    select distinct on (ci.id) ci.id as item_id, cl.id as location_id, cl.distance_meters,
                           lv.currency_code, lv.price as min_price, v.id as variant_id,
                           (case when ci.item_type = 'SERVICE' then cl.service_enabled and lv.inventory_mode is null
                                  when ci.item_type = 'PRODUCT' then coalesce(lv.inventory_mode = 'UNTRACKED' or
                                    (lv.inventory_mode = 'TRACKED' and coalesce(ib.stock_on_hand - ib.reserved_quantity, 0) > 0), false)
                                  else false end) as in_stock
                    from catalog_items ci
                    join variants v on v.catalog_item_id = ci.id and v.variant_status = 'ACTIVE' and v.deleted_at is null
                    join location_variants lv on lv.variant_id = v.id and lv.deleted_at is null and lv.is_available
                    join candidate_locations cl on cl.id = lv.merchant_location_id
                        and cl.merchant_profile_id = ci.merchant_profile_id
                    left join inventory_balances ib on ib.location_variant_id = lv.id
                    where ci.listing_status = 'ACTIVE'
                      and ci.moderation_status in ('NOT_REQUIRED', 'APPROVED') and ci.deleted_at is null
                      and (:canServe = false or (
                            (ci.item_type = 'PRODUCT' and (cl.pickup_enabled or (
                                cl.seller_delivery_enabled and exists (
                                    select 1 from shipping_policies sp
                                    where sp.merchant_location_id=cl.id and sp.policy_status='ACTIVE'
                                ) and exists (
                                    select 1 from delivery_coverages dc
                                    where dc.merchant_location_id = cl.id and dc.coverage_type = 'PRODUCT_DELIVERY'
                                      and dc.coverage_status = 'ACTIVE' and (
                                        (dc.radius_enabled and st_dwithin(cl.geo_point,
                                            st_setsrid(st_makepoint(:lng, :lat), 4326)::geography, dc.radius_meters))
                                        or (dc.area_enabled and cast(:contextAreaId as uuid) is not null and exists (
                                            select 1 from delivery_coverage_areas dca
                                            where dca.delivery_coverage_id = dc.id and dca.location_area_id = cast(:contextAreaId as uuid)
                                        ))
                                      )
                                )
                            )))
                            or (ci.item_type = 'SERVICE' and cl.service_enabled and exists (
                                select 1 from delivery_coverages dc
                                where dc.merchant_location_id = cl.id and dc.coverage_type = 'SERVICE_AREA'
                                  and dc.coverage_status = 'ACTIVE' and (
                                    (dc.radius_enabled and st_dwithin(cl.geo_point,
                                        st_setsrid(st_makepoint(:lng, :lat), 4326)::geography, dc.radius_meters))
                                    or (dc.area_enabled and cast(:contextAreaId as uuid) is not null and exists (
                                        select 1 from delivery_coverage_areas dca
                                        where dca.delivery_coverage_id = dc.id and dca.location_area_id = cast(:contextAreaId as uuid)
                                    ))
                                  )
                            ))
                          ))
                    -- Prefer a buyable offer, then retain nearest-branch and cheapest-price ordering.
                    -- If every eligible offer is sold out, the nearest branch remains visible.
                    order by ci.id, in_stock desc, cl.distance_meters, cl.id, lv.price asc, lv.id asc
                ), query_term as (
                    select case when :q is null or btrim(:q) = '' then null
                        else websearch_to_tsquery('simple', unaccent(cast(:q as text))) end as query
                )
                , eligible as (
                select ci.id as item_id, ci.item_type, ci.listing_kind, ci.name, ci.slug, ci.created_at, ci.primary_category_id,
                       mp.id as merchant_id, mp.name as merchant_name, mp.slug as merchant_slug,
                       cl.id as location_id, cl.name as location_name, cl.address_text, cl.timezone,
                       rp.distance_meters, rp.min_price, rp.currency_code, rp.variant_id, rp.in_stock,
                       case when qt.query is null then null
                            else round(ts_rank_cd(ci.search_vector, qt.query)::numeric, 8) end as rank_key
                from resolved rp
                join catalog_items ci on ci.id = rp.item_id
                join merchant_profiles mp on mp.id = ci.merchant_profile_id
                    and mp.merchant_status = 'ACTIVE' and mp.moderation_status in ('NOT_REQUIRED', 'APPROVED') and mp.deleted_at is null
                join candidate_locations cl on cl.id = rp.location_id
                cross join query_term qt
                where (qt.query is null or ci.search_vector @@ qt.query)
                %s
                )
                """.formatted(filters);
        return new QueryParts(sql, parameters);
    }

    private static void appendCursorPredicate(StringBuilder filters, MapSqlParameterSource parameters,
            CatalogSort sort, CatalogCursor cursor) {
        if (cursor == null) return;
        parameters.addValue("cursorItemId", cursor.itemId());
        switch (sort) {
            case DISCOVERY -> throw new IllegalArgumentException("Discovery uses numbered pages.");
            case DISTANCE -> {
                filters.append(" and (rp.distance_meters, ci.id) > (:cursorDistance, :cursorItemId)");
                parameters.addValue("cursorDistance", cursor.distanceMeters());
            }
            case PRICE_ASC -> {
                filters.append(" and (rp.min_price, ci.id) > (:cursorPrice, :cursorItemId)");
                parameters.addValue("cursorPrice", cursor.price());
            }
            case PRICE_DESC -> {
                filters.append(" and (rp.min_price, ci.id) < (:cursorPrice, :cursorItemId)");
                parameters.addValue("cursorPrice", cursor.price());
            }
            case NEWEST -> {
                filters.append(" and (ci.created_at, ci.id) < (:cursorCreatedAt, :cursorItemId)");
                parameters.addValue("cursorCreatedAt", cursor.createdAt().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE);
            }
            case RELEVANCE -> {
                String rank = "round(ts_rank_cd(ci.search_vector, qt.query)::numeric, 8)";
                filters.append(" and (" + rank + " < :cursorRank or (" + rank + " = :cursorRank and "
                        + "(rp.distance_meters > :cursorDistance or (rp.distance_meters = :cursorDistance and ci.id > :cursorItemId))))");
                parameters.addValue("cursorRank", cursor.rank());
                parameters.addValue("cursorDistance", cursor.distanceMeters());
            }
        }
    }

    private static String orderBy(CatalogSort sort) {
        return switch (sort) {
            case DISCOVERY -> throw new IllegalArgumentException("Discovery uses its ranked page keys.");
            case RELEVANCE -> "order by p.rank_key desc, p.distance_meters asc, p.item_id asc";
            case DISTANCE -> "order by p.distance_meters asc, p.item_id asc";
            case PRICE_ASC -> "order by p.min_price asc, p.item_id asc";
            case PRICE_DESC -> "order by p.min_price desc, p.item_id desc";
            case NEWEST -> "order by p.created_at desc, p.item_id desc";
        };
    }

    private static String normalizedTerm(String q) {
        return q == null || q.isBlank() ? null : q.trim();
    }

    private Row map(ResultSet result, int ignored) throws SQLException {
        return new Row(result.getObject("item_id", UUID.class), CatalogItemType.valueOf(result.getString("item_type")),
                ListingKind.valueOf(result.getString("listing_kind")), result.getString("name"), result.getString("slug"),
                result.getTimestamp("created_at").toInstant(), result.getObject("merchant_id", UUID.class),
                result.getString("merchant_name"), result.getString("merchant_slug"), result.getObject("location_id", UUID.class),
                result.getString("location_name"), result.getString("address_text"), result.getString("timezone"),
                result.getLong("distance_meters"), result.getLong("min_price"), result.getString("currency_code"),
                result.getObject("variant_id", UUID.class), result.getBoolean("in_stock"),
                result.getObject("primary_media_id", UUID.class), result.getString("primary_media_mime_type"),
                result.getString("primary_media_storage_key"), result.getBigDecimal("rank_key"));
    }
}
