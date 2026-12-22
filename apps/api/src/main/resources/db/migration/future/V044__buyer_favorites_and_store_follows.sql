-- V044: Buyer Product Favorites (BUI-14) and Buyer Store Follows (BUI-15) (CoVie V4 Phases 03-04)
CREATE TABLE IF NOT EXISTS buyer_product_favorites (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ux_buyer_product_favorite UNIQUE (user_id, catalog_item_id)
);

CREATE INDEX IF NOT EXISTS ix_buyer_product_favorites_user_created
    ON buyer_product_favorites (user_id, created_at DESC, catalog_item_id DESC);

CREATE TABLE IF NOT EXISTS buyer_merchant_follows (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    merchant_profile_id UUID NOT NULL REFERENCES merchant_profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ux_buyer_merchant_follow UNIQUE (user_id, merchant_profile_id)
);

CREATE INDEX IF NOT EXISTS ix_buyer_merchant_follows_user_created
    ON buyer_merchant_follows (user_id, created_at DESC, merchant_profile_id DESC);

CREATE INDEX IF NOT EXISTS ix_buyer_merchant_follows_merchant
    ON buyer_merchant_follows (merchant_profile_id);
