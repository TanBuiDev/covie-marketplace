package vn.covie.engagement.application;

/** Canonical shopping read model with purchasable-price precedence. The persisted V046
 * view is intentionally not modified: the release gate requires matching migrations. */
public final class ShoppingOfferSql {
    private ShoppingOfferSql() {}

    public static final String CTE = """
            with shopping_offers as (
              SELECT DISTINCT ON (ci.id) ci.id, ci.name, ci.slug, ci.item_type, ci.listing_kind, ci.primary_category_id,
                     ci.created_at, mp.id AS merchant_id, mp.name AS merchant_name, mp.slug AS merchant_slug,
                     lv.price, v.id as variant_id, ml.id as location_id,
                     (case when ci.item_type = 'SERVICE' then ml.service_enabled and lv.inventory_mode is null
                                  when ci.item_type = 'PRODUCT' then coalesce(lv.inventory_mode = 'UNTRACKED' or
                                    (lv.inventory_mode = 'TRACKED' and coalesce(ib.stock_on_hand - ib.reserved_quantity, 0) > 0), false)
                                  else false end) AS in_stock
              FROM catalog_items ci
              JOIN merchant_profiles mp ON mp.id = ci.merchant_profile_id
              JOIN variants v ON v.catalog_item_id = ci.id AND v.deleted_at IS NULL AND v.variant_status = 'ACTIVE'
              JOIN location_variants lv ON lv.variant_id = v.id AND lv.deleted_at IS NULL AND lv.is_available
              JOIN merchant_locations ml ON ml.id = lv.merchant_location_id AND ml.merchant_profile_id = mp.id
                  AND ml.deleted_at IS NULL AND ml.location_status = 'ACTIVE'
              LEFT JOIN inventory_balances ib ON ib.location_variant_id = lv.id
              WHERE ci.deleted_at IS NULL AND ci.listing_status = 'ACTIVE'
                AND ci.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                AND mp.deleted_at IS NULL AND mp.merchant_status = 'ACTIVE'
                AND mp.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
              ORDER BY ci.id, in_stock DESC, lv.price ASC, lv.id ASC
            )
            """;
}
