package vn.covie.engagement.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.catalog.application.PublicMerchantViewService;
import vn.covie.catalog.model.CatalogItemEntity;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.CatalogModerationStatus;
import vn.covie.catalog.model.ListingKind;
import vn.covie.catalog.model.ListingStatus;
import vn.covie.catalog.persistence.CatalogItemRepository;
import vn.covie.engagement.api.dto.FavoriteItemSummaryResponse;
import vn.covie.engagement.api.dto.FavoriteStatusResponse;
import vn.covie.engagement.api.dto.FollowStatusResponse;
import vn.covie.engagement.api.dto.FollowedMerchantSummaryResponse;
import vn.covie.engagement.api.dto.MerchantFollowSummaryResponse;
import vn.covie.engagement.api.dto.PagedFavoritesResponse;
import vn.covie.engagement.api.dto.PagedFollowsResponse;
import vn.covie.media.storage.StorageProperties;
import vn.covie.shared.id.UuidV7Generator;
import vn.covie.shared.security.CurrentActor;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class BuyerEngagementService {
    private static final int MAX_BATCH_IDS = 100;
    private static final int MAX_PAGE_SIZE = 50;

    private final NamedParameterJdbcTemplate jdbc;
    private final CatalogItemRepository catalogItems;
    private final PublicMerchantViewService merchants;
    private final StorageProperties storage;
    private final CurrentActorProvider actors;
    private final UuidV7Generator ids;
    private final AppClock clock;

    public BuyerEngagementService(
            NamedParameterJdbcTemplate jdbc,
            CatalogItemRepository catalogItems,
            PublicMerchantViewService merchants,
            StorageProperties storage,
            CurrentActorProvider actors,
            UuidV7Generator ids,
            AppClock clock) {
        this.jdbc = jdbc;
        this.catalogItems = catalogItems;
        this.merchants = merchants;
        this.storage = storage;
        this.actors = actors;
        this.ids = ids;
        this.clock = clock;
    }

    @Transactional
    public FavoriteStatusResponse addFavorite(UUID itemId) {
        CurrentActor actor = actors.currentActor();
        CatalogItemEntity item = catalogItems.findById(itemId)
                .filter(ci -> ci.getDeletedAt() == null
                        && ci.getListingStatus() == ListingStatus.ACTIVE
                        && (ci.getModerationStatus() == CatalogModerationStatus.NOT_REQUIRED
                            || ci.getModerationStatus() == CatalogModerationStatus.APPROVED))
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Không tìm thấy sản phẩm hoặc dịch vụ."));
        merchants.requireVisible(item.getMerchantProfileId());

        jdbc.update(ShoppingOfferSql.CTE + """
                INSERT INTO buyer_product_favorites (id, user_id, catalog_item_id, created_at, observed_price, observed_stock)
                SELECT :id, :userId, :itemId, :createdAt, s.price, coalesce(s.in_stock,false)
                FROM (values (1)) seed(x) LEFT JOIN shopping_offers s ON s.id=:itemId
                ON CONFLICT (user_id, catalog_item_id) DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("id", ids.generate())
                        .addValue("userId", actor.userId())
                        .addValue("itemId", itemId)
                        .addValue("createdAt", Timestamp.from(clock.now())));
        return new FavoriteStatusResponse(Set.of(itemId));
    }

    @Transactional
    public void removeFavorite(UUID itemId) {
        CurrentActor actor = actors.currentActor();
        jdbc.update("""
                DELETE FROM buyer_product_favorites
                WHERE user_id = :userId AND catalog_item_id = :itemId
                """,
                new MapSqlParameterSource()
                        .addValue("userId", actor.userId())
                        .addValue("itemId", itemId));
    }

    @Transactional(readOnly = true)
    public FavoriteStatusResponse favoriteStatuses(List<UUID> itemIds) {
        CurrentActor actor = actors.currentActor();
        if (itemIds == null || itemIds.isEmpty()) {
            return new FavoriteStatusResponse(Set.of());
        }
        List<UUID> distinct = itemIds.stream().distinct().toList();
        if (distinct.size() > MAX_BATCH_IDS) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tối đa 100 sản phẩm mỗi lần kiểm tra.");
        }
        List<UUID> hits = jdbc.query("""
                SELECT catalog_item_id
                FROM buyer_product_favorites
                WHERE user_id = :userId AND catalog_item_id IN (:itemIds)
                """,
                new MapSqlParameterSource()
                        .addValue("userId", actor.userId())
                        .addValue("itemIds", distinct),
                (rs, rowNum) -> rs.getObject("catalog_item_id", UUID.class));
        return new FavoriteStatusResponse(new LinkedHashSet<>(hits));
    }

    @Transactional(readOnly = true)
    public PagedFavoritesResponse listFavorites(int page, int size) {
        CurrentActor actor = actors.currentActor();
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        int offset = safePage * safeSize;

        Long totalObj = jdbc.queryForObject("""
                SELECT count(*)
                FROM buyer_product_favorites f
                JOIN catalog_items ci ON ci.id = f.catalog_item_id
                JOIN merchant_profiles mp ON mp.id = ci.merchant_profile_id
                WHERE f.user_id = :userId
                  AND ci.deleted_at IS NULL
                  AND ci.listing_status = 'ACTIVE'
                  AND ci.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                  AND mp.deleted_at IS NULL
                  AND mp.merchant_status = 'ACTIVE'
                  AND mp.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                """,
                new MapSqlParameterSource("userId", actor.userId()),
                Long.class);
        long total = totalObj == null ? 0L : totalObj;

        List<FavoriteItemSummaryResponse> items = jdbc.query("""
                SELECT
                  ci.id AS item_id,
                  ci.name AS item_name,
                  ci.slug AS item_slug,
                  ci.item_type,
                  ci.listing_kind,
                  mp.id AS merchant_id,
                  mp.name AS merchant_name,
                  mp.slug AS merchant_slug,
                  offer.price AS price_from_vnd,
                  offer.currency_code,
                  offer.has_offer, offer.variant_id, offer.location_id,
                  media.id AS primary_media_id,
                  media.storage_key AS primary_media_storage_key,
                  f.created_at AS favorited_at
                FROM buyer_product_favorites f
                JOIN catalog_items ci ON ci.id = f.catalog_item_id
                JOIN merchant_profiles mp ON mp.id = ci.merchant_profile_id
                LEFT JOIN LATERAL (
                  SELECT lv.price, lv.currency_code, v.id AS variant_id, ml.id AS location_id,
                    (case when ci.item_type = 'SERVICE' then ml.service_enabled and lv.inventory_mode is null
                                  when ci.item_type = 'PRODUCT' then coalesce(lv.inventory_mode = 'UNTRACKED' or
                                    (lv.inventory_mode = 'TRACKED' and coalesce(ib.stock_on_hand - ib.reserved_quantity, 0) > 0), false)
                                  else false end) AS has_offer
                  FROM variants v
                  JOIN location_variants lv ON lv.variant_id = v.id
                  JOIN merchant_locations ml ON ml.id = lv.merchant_location_id AND ml.merchant_profile_id = ci.merchant_profile_id
                  LEFT JOIN inventory_balances ib ON ib.location_variant_id = lv.id
                  WHERE v.catalog_item_id = ci.id
                    AND v.deleted_at IS NULL
                    AND v.variant_status = 'ACTIVE'
                    AND lv.deleted_at IS NULL
                    AND lv.is_available
                    AND ml.deleted_at IS NULL
                    AND ml.location_status = 'ACTIVE'
                  ORDER BY has_offer DESC, lv.price ASC, lv.id ASC
                  LIMIT 1
                ) offer ON true
                LEFT JOIN LATERAL (
                  SELECT ma.id, ma.storage_key
                  FROM catalog_item_media cim
                  JOIN media_assets ma ON ma.id = cim.media_asset_id
                  WHERE cim.catalog_item_id = ci.id
                    AND ma.media_status = 'READY'
                    AND ma.deleted_at IS NULL
                  ORDER BY cim.is_primary DESC, cim.sort_order ASC, ma.id ASC
                  LIMIT 1
                ) media ON true
                WHERE f.user_id = :userId
                  AND ci.deleted_at IS NULL
                  AND ci.listing_status = 'ACTIVE'
                  AND ci.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                  AND mp.deleted_at IS NULL
                  AND mp.merchant_status = 'ACTIVE'
                  AND mp.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                ORDER BY f.created_at DESC, ci.id DESC
                LIMIT :limit OFFSET :offset
                """,
                new MapSqlParameterSource()
                        .addValue("userId", actor.userId())
                        .addValue("limit", safeSize)
                        .addValue("offset", offset),
                (rs, rowNum) -> {
                    Long price = rs.getObject("price_from_vnd", Long.class);
                    UUID mediaId = rs.getObject("primary_media_id", UUID.class);
                    boolean hasOffer = Boolean.TRUE.equals(rs.getObject("has_offer", Boolean.class));
                    return new FavoriteItemSummaryResponse(
                            rs.getObject("item_id", UUID.class),
                            rs.getString("item_name"),
                            rs.getString("item_slug"),
                            CatalogItemType.valueOf(rs.getString("item_type")),
                            ListingKind.valueOf(rs.getString("listing_kind")),
                            rs.getObject("merchant_id", UUID.class),
                            rs.getString("merchant_name"),
                            rs.getString("merchant_slug"),
                            price,
                            rs.getString("currency_code") != null ? rs.getString("currency_code") : "VND",
                            mediaId == null ? null : "/api/v1/catalog/items/" + rs.getString("item_id") + "/images/" + mediaId,
                            hasOffer,
                            rs.getTimestamp("favorited_at").toInstant(),
                            rs.getObject("variant_id", UUID.class), rs.getObject("location_id", UUID.class));
                });

        return new PagedFavoritesResponse(items, safePage, safeSize, total, (long) (safePage + 1) * safeSize < total);
    }

    @Transactional
    public MerchantFollowSummaryResponse followMerchant(UUID merchantId) {
        CurrentActor actor = actors.currentActor();
        merchants.requireVisible(merchantId);

        jdbc.update("""
                INSERT INTO buyer_merchant_follows (id, user_id, merchant_profile_id, created_at)
                VALUES (:id, :userId, :merchantId, :createdAt)
                ON CONFLICT (user_id, merchant_profile_id) DO NOTHING
                """,
                new MapSqlParameterSource()
                        .addValue("id", ids.generate())
                        .addValue("userId", actor.userId())
                        .addValue("merchantId", merchantId)
                        .addValue("createdAt", Timestamp.from(clock.now())));

        return new MerchantFollowSummaryResponse(merchantId, countFollowers(merchantId), true);
    }

    @Transactional
    public void unfollowMerchant(UUID merchantId) {
        CurrentActor actor = actors.currentActor();
        jdbc.update("""
                DELETE FROM buyer_merchant_follows
                WHERE user_id = :userId AND merchant_profile_id = :merchantId
                """,
                new MapSqlParameterSource()
                        .addValue("userId", actor.userId())
                        .addValue("merchantId", merchantId));
    }

    @Transactional(readOnly = true)
    public FollowStatusResponse followStatuses(List<UUID> merchantIds) {
        CurrentActor actor = actors.currentActor();
        if (merchantIds == null || merchantIds.isEmpty()) {
            return new FollowStatusResponse(Set.of());
        }
        List<UUID> distinct = merchantIds.stream().distinct().toList();
        if (distinct.size() > MAX_BATCH_IDS) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tối đa 100 cửa hàng mỗi lần kiểm tra.");
        }
        List<UUID> hits = jdbc.query("""
                SELECT merchant_profile_id
                FROM buyer_merchant_follows
                WHERE user_id = :userId AND merchant_profile_id IN (:merchantIds)
                """,
                new MapSqlParameterSource()
                        .addValue("userId", actor.userId())
                        .addValue("merchantIds", distinct),
                (rs, rowNum) -> rs.getObject("merchant_profile_id", UUID.class));
        return new FollowStatusResponse(new LinkedHashSet<>(hits));
    }

    @Transactional(readOnly = true)
    public PagedFollowsResponse listFollows(int page, int size) {
        CurrentActor actor = actors.currentActor();
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        int offset = safePage * safeSize;

        Long totalObj = jdbc.queryForObject("""
                SELECT count(*)
                FROM buyer_merchant_follows f
                JOIN merchant_profiles mp ON mp.id = f.merchant_profile_id
                WHERE f.user_id = :userId
                  AND mp.deleted_at IS NULL
                  AND mp.merchant_status = 'ACTIVE'
                  AND mp.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                """,
                new MapSqlParameterSource("userId", actor.userId()),
                Long.class);
        long total = totalObj == null ? 0L : totalObj;

        List<FollowedMerchantSummaryResponse> items = jdbc.query("""
                SELECT
                  mp.id AS merchant_id,
                  mp.name,
                  mp.slug,
                  mp.description,
                  ma.id AS logo_media_id,
                  ma.storage_key AS logo_storage_key,
                  (SELECT count(*) FROM merchant_locations ml
                   WHERE ml.merchant_profile_id = mp.id AND ml.deleted_at IS NULL AND ml.location_status = 'ACTIVE') AS active_locations_count,
                  (SELECT count(*) FROM buyer_merchant_follows bmf
                   WHERE bmf.merchant_profile_id = mp.id) AS follower_count,
                  f.created_at AS followed_at
                FROM buyer_merchant_follows f
                JOIN merchant_profiles mp ON mp.id = f.merchant_profile_id
                LEFT JOIN media_assets ma ON ma.id = mp.logo_media_id AND ma.media_status = 'READY' AND ma.deleted_at IS NULL
                WHERE f.user_id = :userId
                  AND mp.deleted_at IS NULL
                  AND mp.merchant_status = 'ACTIVE'
                  AND mp.moderation_status IN ('NOT_REQUIRED', 'APPROVED')
                ORDER BY f.created_at DESC, mp.id DESC
                LIMIT :limit OFFSET :offset
                """,
                new MapSqlParameterSource()
                        .addValue("userId", actor.userId())
                        .addValue("limit", safeSize)
                        .addValue("offset", offset),
                (rs, rowNum) -> new FollowedMerchantSummaryResponse(
                        rs.getObject("merchant_id", UUID.class),
                        rs.getString("name"),
                        rs.getString("slug"),
                        rs.getString("description"),
                        resolveMediaUrl(
                                rs.getObject("logo_media_id", UUID.class),
                                rs.getString("logo_storage_key")),
                        rs.getLong("active_locations_count"),
                        rs.getLong("follower_count"),
                        rs.getTimestamp("followed_at").toInstant()));

        return new PagedFollowsResponse(items, safePage, safeSize, total, (long) (safePage + 1) * safeSize < total);
    }

    @Transactional(readOnly = true)
    public MerchantFollowSummaryResponse merchantFollowSummary(UUID merchantId) {
        merchants.requireVisible(merchantId);
        long followerCount = countFollowers(merchantId);
        boolean following = actors.optionalActor()
                .map(actor -> {
                    Long cnt = jdbc.queryForObject("""
                            SELECT count(*)
                            FROM buyer_merchant_follows
                            WHERE user_id = :userId AND merchant_profile_id = :merchantId
                            """,
                            new MapSqlParameterSource()
                                    .addValue("userId", actor.userId())
                                    .addValue("merchantId", merchantId),
                            Long.class);
                    return cnt != null && cnt > 0;
                })
                .orElse(false);
        return new MerchantFollowSummaryResponse(merchantId, followerCount, following);
    }

    private long countFollowers(UUID merchantId) {
        Long cnt = jdbc.queryForObject("""
                SELECT count(*)
                FROM buyer_merchant_follows
                WHERE merchant_profile_id = :merchantId
                """,
                new MapSqlParameterSource("merchantId", merchantId),
                Long.class);
        return cnt == null ? 0L : cnt;
    }

    private String resolveMediaUrl(UUID mediaId, String storageKey) {
        if (mediaId == null || storageKey == null || storageKey.isBlank()) {
            return null;
        }
        if (storage.publicBaseUrl() != null) {
            String base = storage.publicBaseUrl().toString().replaceAll("/+$", "");
            return base + "/" + storageKey;
        }
        return "/api/v1/media/" + mediaId + "/content";
    }
}
