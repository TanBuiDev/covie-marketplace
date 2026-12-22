-- One observation per favorite. Removing a favorite also removes its watch.
ALTER TABLE buyer_product_favorites
    ADD COLUMN observed_price bigint,
    ADD COLUMN previous_price bigint,
    ADD COLUMN observed_stock boolean,
    ADD COLUMN price_changed_at timestamptz,
    ADD COLUMN restocked_at timestamptz,
    ADD COLUMN watch_read_at timestamptz;

CREATE INDEX ix_order_items_product_pair ON order_items (catalog_item_id, order_id);

CREATE VIEW shopping_offers AS
SELECT ci.id, ci.name, ci.slug, ci.item_type, ci.listing_kind, ci.primary_category_id,
       ci.created_at, mp.id AS merchant_id, mp.name AS merchant_name, mp.slug AS merchant_slug,
       min(lv.price) AS price,
       coalesce(bool_or(lv.inventory_mode IS DISTINCT FROM 'TRACKED'
                OR ib.stock_on_hand > ib.reserved_quantity), false) AS in_stock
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
GROUP BY ci.id, mp.id;

UPDATE buyer_product_favorites f SET observed_price = s.price, observed_stock = s.in_stock
FROM shopping_offers s WHERE s.id = f.catalog_item_id;
