package vn.covie.catalog.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.beans.factory.annotation.Autowired;
import vn.covie.settings.application.SystemSettingResolver;
import vn.covie.settings.application.SystemSettingContext;
import vn.covie.shared.time.AppClock;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.api.dto.publicview.PublicMerchantCatalogCursor;
import vn.covie.catalog.model.ListingKind;

@Repository
public class JdbcPublicMerchantCatalogRepository implements PublicMerchantCatalogRepository {
    static final String PUBLIC_AVAILABILITY = """
            ci.listing_status = 'ACTIVE'
            and ci.moderation_status in ('NOT_REQUIRED', 'APPROVED')
            and ci.deleted_at is null
            and v.variant_status = 'ACTIVE'
            and v.deleted_at is null
            and lv.is_available
            and lv.deleted_at is null
            and ml.location_status = 'ACTIVE'
            and ml.deleted_at is null
            and ml.merchant_profile_id = ci.merchant_profile_id
            and (:billingEnforced = false or exists (
                select 1 from billing_entitlement_grants bge
                where bge.merchant_id = ci.merchant_profile_id and bge.revoked_at is null
                  and bge.valid_from <= cast(:billingNow as timestamptz)
                  and bge.valid_until > cast(:billingNow as timestamptz)
            ))
            """;

    private final NamedParameterJdbcTemplate jdbc;
    private final SystemSettingResolver settings;
    private final AppClock clock;

    public JdbcPublicMerchantCatalogRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc; this.settings = null; this.clock = null;
    }

    @Autowired
    public JdbcPublicMerchantCatalogRepository(NamedParameterJdbcTemplate jdbc,
            SystemSettingResolver settings, AppClock clock) {
        this.jdbc = jdbc; this.settings = settings; this.clock = clock;
    }

    private MapSqlParameterSource visibilityParameters(UUID merchantId) {
        return new MapSqlParameterSource()
            .addValue("merchantId", merchantId)
            .addValue("billingEnforced", settings != null &&
                settings.bool("billing.enforcement_enabled", SystemSettingContext.globalOnly()))
            .addValue("billingNow", (clock == null ? java.time.Instant.now() : clock.now())
                .atOffset(java.time.ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE);
    }

    @Override
    public List<CatalogItemType> findCatalogTypes(UUID merchantId) {
        String sql = """
                select distinct ci.item_type
                from catalog_items ci
                join variants v on v.catalog_item_id = ci.id
                join location_variants lv on lv.variant_id = v.id
                join merchant_locations ml on ml.id = lv.merchant_location_id
                where ci.merchant_profile_id = :merchantId
                  and %s
                order by ci.item_type
                """.formatted(PUBLIC_AVAILABILITY);
        return jdbc.query(sql, visibilityParameters(merchantId),
                (result, ignored) -> CatalogItemType.valueOf(result.getString("item_type")));
    }

    @Override
    public List<Row> findItems(UUID merchantId, PublicMerchantCatalogCursor cursor, int fetchLimit) {
        return findItems(merchantId, cursor, fetchLimit, List.of());
    }

    @Override
    public List<Row> selected(UUID merchantId, List<UUID> ids) {
        return ids.isEmpty() ? List.of() : findItems(merchantId, null, ids.size(), ids);
    }

    private List<Row> findItems(UUID merchantId, PublicMerchantCatalogCursor cursor, int fetchLimit, List<UUID> ids) {
        MapSqlParameterSource parameters = visibilityParameters(merchantId)
                .addValue("fetchLimit", fetchLimit);
        String cursorPredicate = "";
        if (!ids.isEmpty()) {
            parameters.addValue("selectedIds", ids);
            cursorPredicate = "and public_item.item_id in (:selectedIds)";
        }
        if (cursor != null) {
            cursorPredicate = "and (public_item.created_at, public_item.item_id) < (:cursorCreatedAt, :cursorItemId)";
            parameters.addValue("cursorCreatedAt", cursor.createdAt().atOffset(ZoneOffset.UTC), Types.TIMESTAMP_WITH_TIMEZONE)
                    .addValue("cursorItemId", cursor.itemId());
        }
        String sql = """
                with public_item as (
                    select distinct on (ci.id)
                           ci.id as item_id, ci.item_type, ci.listing_kind, ci.name, ci.slug, ci.created_at,
                           lv.price, lv.currency_code, v.id as variant_id, ml.id as location_id,
                           (case when ci.item_type = 'SERVICE' then ml.service_enabled and lv.inventory_mode is null
                                  when ci.item_type = 'PRODUCT' then coalesce(lv.inventory_mode = 'UNTRACKED' or
                                    (lv.inventory_mode = 'TRACKED' and coalesce(ib.stock_on_hand - ib.reserved_quantity, 0) > 0), false)
                                  else false end) as in_stock
                    from catalog_items ci
                    join variants v on v.catalog_item_id = ci.id
                    join location_variants lv on lv.variant_id = v.id
                    join merchant_locations ml on ml.id = lv.merchant_location_id
                    left join inventory_balances ib on ib.location_variant_id = lv.id
                    where ci.merchant_profile_id = :merchantId
                      and %s
                    order by ci.id, in_stock desc, lv.price asc, lv.id asc
                )
                select public_item.*,
                       media.id as primary_media_id,
                       media.mime_type as primary_media_mime_type,
                       media.storage_key as primary_media_storage_key
                from public_item
                left join lateral (
                    select ma.id, ma.mime_type, ma.storage_key
                    from catalog_item_media cim
                    join media_assets ma on ma.id = cim.media_asset_id
                    where cim.catalog_item_id = public_item.item_id
                      and cim.is_primary
                      and ma.media_status = 'READY'
                      and ma.deleted_at is null
                    order by cim.sort_order asc, ma.id asc
                    limit 1
                ) media on true
                where true %s
                order by public_item.created_at desc, public_item.item_id desc
                limit :fetchLimit
                """.formatted(PUBLIC_AVAILABILITY, cursorPredicate);
        return jdbc.query(sql, parameters, this::mapItem);
    }

    @Override
    public List<PromoRow> promotable(UUID merchantId, UUID locationId, List<UUID> ids, int limit) {
        var p = visibilityParameters(merchantId)
                .addValue("locationId", locationId, Types.OTHER)
                .addValue("limit", limit);
        String scoped = "";
        if (!ids.isEmpty()) {
            p.addValue("selectedIds", ids);
            scoped = "and ci.id in (:selectedIds)";
        }
        String sql = """
                with public_item as (
                    select distinct on (ci.id)
                           ci.id as item_id, ci.item_type, ci.listing_kind, ci.name, ci.slug, ci.created_at,
                           lv.price, lv.currency_code, v.id as variant_id, v.variant_name, ml.id as location_id, true as in_stock
                    from catalog_items ci
                    join variants v on v.catalog_item_id = ci.id
                    join location_variants lv on lv.variant_id = v.id
                    join merchant_locations ml on ml.id = lv.merchant_location_id
                    left join inventory_balances ib on ib.location_variant_id = lv.id
                    where ci.merchant_profile_id = :merchantId
                      and ci.item_type = 'PRODUCT'
                      and lv.currency_code = 'VND'
                      and (cast(:locationId as uuid) is null or ml.id = :locationId)
                      and (lv.inventory_mode = 'UNTRACKED' or
                           (lv.inventory_mode = 'TRACKED' and coalesce(ib.stock_on_hand - ib.reserved_quantity,0) > 0))
                      and %s %s
                    order by ci.id, lv.price asc, lv.id asc
                ), chosen as (
                    select * from public_item order by created_at desc, item_id desc limit :limit
                )
                select chosen.*, media.id as primary_media_id, media.mime_type as primary_media_mime_type,
                       media.storage_key as primary_media_storage_key
                from chosen
                left join lateral (
                    select ma.id, ma.mime_type, ma.storage_key
                    from catalog_item_media cim
                    join media_assets ma on ma.id = cim.media_asset_id
                    where cim.catalog_item_id = chosen.item_id and cim.is_primary
                      and ma.media_status = 'READY' and ma.deleted_at is null
                    order by cim.sort_order, ma.id limit 1
                ) media on true
                order by chosen.created_at desc, chosen.item_id desc
                """.formatted(PUBLIC_AVAILABILITY, scoped);
        return jdbc.query(sql, p, (rs, n) -> new PromoRow(mapItem(rs,n), rs.getObject("variant_id",UUID.class),
                rs.getString("variant_name"), rs.getObject("location_id",UUID.class)));
    }

    private Row mapItem(ResultSet result, int ignored) throws SQLException {
        return new Row(result.getObject("item_id", UUID.class),
                CatalogItemType.valueOf(result.getString("item_type")),
                ListingKind.valueOf(result.getString("listing_kind")), result.getString("name"),
                result.getString("slug"), result.getTimestamp("created_at").toInstant(), result.getLong("price"),
                result.getString("currency_code"), result.getObject("variant_id", UUID.class),
                result.getObject("location_id", UUID.class), result.getBoolean("in_stock"),
                result.getObject("primary_media_id", UUID.class),
                result.getString("primary_media_mime_type"), result.getString("primary_media_storage_key"));
    }
}
