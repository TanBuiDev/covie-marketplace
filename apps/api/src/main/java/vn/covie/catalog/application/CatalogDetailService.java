package vn.covie.catalog.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.locationtech.jts.geom.Point;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import vn.covie.billing.application.BillingEntitlementService;
import vn.covie.catalog.api.dto.publicview.CatalogItemDetailResponse;
import vn.covie.catalog.api.dto.publicview.PublicMediaResponse;
import vn.covie.catalog.api.dto.publicview.PublicOfferResponse;
import vn.covie.catalog.api.dto.publicview.PublicOptionGroupResponse;
import vn.covie.catalog.api.dto.publicview.PublicOptionValueResponse;
import vn.covie.catalog.api.dto.publicview.PublicVariantResponse;
import vn.covie.catalog.api.dto.publicview.ResolvedMerchantLocationResponse;
import vn.covie.catalog.model.CatalogItemEntity;
import vn.covie.catalog.model.CatalogModerationStatus;
import vn.covie.catalog.model.ListingStatus;
import vn.covie.catalog.model.LocationVariantEntity;
import vn.covie.catalog.model.OptionGroupEntity;
import vn.covie.catalog.model.OptionValueEntity;
import vn.covie.catalog.model.VariantEntity;
import vn.covie.catalog.model.VariantStatus;
import vn.covie.catalog.persistence.CatalogItemMediaRepository;
import vn.covie.catalog.persistence.CatalogItemRepository;
import vn.covie.catalog.persistence.LocationVariantRepository;
import vn.covie.catalog.persistence.OptionGroupRepository;
import vn.covie.catalog.persistence.OptionValueRepository;
import vn.covie.catalog.persistence.VariantOptionValueRepository;
import vn.covie.catalog.persistence.VariantRepository;
import vn.covie.location.application.LocationContext;
import vn.covie.location.application.LocationContextResolver;
import vn.covie.location.application.LocationResolutionSource;
import vn.covie.media.application.MediaUrlResolver;
import vn.covie.media.model.MediaStatus;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantLocationStatus;
import vn.covie.merchants.model.MerchantProfileEntity;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.shared.money.Money;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class CatalogDetailService {
    private static final double WGS84_SEMI_MAJOR_METERS = 6_378_137d;
    private static final double WGS84_FLATTENING = 1d / 298.257223563d;

    private final CatalogItemRepository items;
    private final VariantRepository variants;
    private final LocationVariantRepository offers;
    private final vn.covie.inventory.persistence.InventoryBalanceRepository inventoryBalances;
    private final MerchantLocationRepository locations;
    private final CatalogItemMediaRepository itemMedia;
    private final OptionGroupRepository optionGroups;
    private final OptionValueRepository optionValues;
    private final VariantOptionValueRepository variantOptions;
    private final LocationContextResolver contexts;
    private final PublicMerchantViewService merchantViews;
    private final MediaUrlResolver mediaUrls;
    private BillingEntitlementService billing;
    private vn.covie.promotions.application.DealService deals;
    @Autowired public void setDealPricing(vn.covie.promotions.application.DealService deals) { this.deals=deals; }

    @Autowired public void setBillingEntitlements(BillingEntitlementService billing) {
        this.billing = java.util.Objects.requireNonNull(billing);
    }

    public CatalogDetailService(CatalogItemRepository items, VariantRepository variants,
            LocationVariantRepository offers, MerchantLocationRepository locations,
            vn.covie.inventory.persistence.InventoryBalanceRepository inventoryBalances,
            CatalogItemMediaRepository itemMedia, OptionGroupRepository optionGroups,
            OptionValueRepository optionValues, VariantOptionValueRepository variantOptions,
            LocationContextResolver contexts, PublicMerchantViewService merchantViews, MediaUrlResolver mediaUrls) {
        this.items = items;
        this.variants = variants;
        this.offers = offers;
        this.inventoryBalances = inventoryBalances;
        this.locations = locations;
        this.itemMedia = itemMedia;
        this.optionGroups = optionGroups;
        this.optionValues = optionValues;
        this.variantOptions = variantOptions;
        this.contexts = contexts;
        this.merchantViews = merchantViews;
        this.mediaUrls = mediaUrls;
    }

    public CatalogItemDetailResponse get(UUID itemId, UUID locationId, UUID addressId, Double lat, Double lng) {
        CatalogItemEntity item = requireVisibleItem(itemId);
        MerchantProfileEntity merchant = merchantViews.requireVisible(item.getMerchantProfileId());
        if (billing != null) {
            var eligible = billing.evaluate(merchant.getId());
            if (eligible.enforced() && !eligible.canSell()) throw notFound();
        }
        List<VariantEntity> activeVariants = variants.findAllByCatalogItemIdAndDeletedAtIsNullOrderBySortOrderAscIdAsc(itemId)
                .stream().filter(variant -> variant.getVariantStatus() == VariantStatus.ACTIVE).toList();
        Map<UUID, VariantEntity> variantsById = activeVariants.stream()
                .collect(java.util.stream.Collectors.toMap(VariantEntity::getId, variant -> variant));
        Map<UUID, MerchantLocationEntity> locationsById = merchantLocations(merchant.getId());
        List<LocationVariantEntity> visibleOffers = offers.findAllActiveRecordsByCatalogItemId(itemId).stream()
                .filter(offer -> variantsById.containsKey(offer.getVariantId()))
                .filter(offer -> locationsById.containsKey(offer.getMerchantLocationId()))
                .toList();
        Map<UUID, Long> availableStock = availableStock(visibleOffers);
        Resolution resolution = resolve(merchant.getId(), item.getItemType(), locationId, addressId, lat, lng,
                locationsById, visibleOffers, availableStock);

        return new CatalogItemDetailResponse(item.getId(), item.getSlug(), item.getItemType(), item.getListingKind(),
                item.getName(), item.getDescription(), merchantViews.toResponse(merchant),
                merchantViews.locationResponse(resolution.location(), resolution.distanceMeters(), resolution.source()),
                media(itemId), optionGroups(itemId), variantResponses(activeVariants, visibleOffers, resolution.location().getId(), merchant.getId(), item.getId(),
                        availableStock, item.getItemType(), canFulfill(item.getItemType(), resolution.location())));
    }

    private CatalogItemEntity requireVisibleItem(UUID itemId) {
        CatalogItemEntity item = items.findById(itemId).orElseThrow(CatalogDetailService::notFound);
        if (item.getDeletedAt() != null || item.getListingStatus() != ListingStatus.ACTIVE
                || (item.getModerationStatus() != CatalogModerationStatus.NOT_REQUIRED
                        && item.getModerationStatus() != CatalogModerationStatus.APPROVED)) {
            throw notFound();
        }
        return item;
    }

    private Map<UUID, MerchantLocationEntity> merchantLocations(UUID merchantId) {
        Map<UUID, MerchantLocationEntity> result = new HashMap<>();
        for (MerchantLocationEntity location : locations.findAllByMerchantProfileIdAndDeletedAtIsNullOrderByNameAscIdAsc(merchantId)) {
            if (location.getLocationStatus() == MerchantLocationStatus.ACTIVE) {
                result.put(location.getId(), location);
            }
        }
        return result;
    }

    private Resolution resolve(UUID merchantId, vn.covie.catalog.model.CatalogItemType type, UUID locationId,
            UUID addressId, Double lat, Double lng, Map<UUID, MerchantLocationEntity> locationsById,
            List<LocationVariantEntity> visibleOffers, Map<UUID, Long> availableStock) {
        Map<UUID, List<LocationVariantEntity>> offersByLocation = new HashMap<>();
        for (LocationVariantEntity offer : visibleOffers) {
            offersByLocation.computeIfAbsent(offer.getMerchantLocationId(), unused -> new ArrayList<>()).add(offer);
        }
        if (locationId != null) {
            MerchantLocationEntity location = locationsById.get(locationId);
            if (location == null || location.getMerchantProfileId() == null || !location.getMerchantProfileId().equals(merchantId)
                    || !hasAvailableOffer(offersByLocation.get(locationId))) {
                throw notFound();
            }
            return new Resolution(location, null, LocationResolutionSource.EXPLICIT_MERCHANT_LOCATION);
        }
        // Explicit location is never silently overridden. Only implicit resolution prefers buyable branches.
        Comparator<MerchantLocationEntity> buyableFirst = Comparator.comparing(location ->
                !canFulfill(type, location) || offersByLocation.get(location.getId()).stream()
                        .noneMatch(offer -> isBuyable(type, offer, availableStock)));
        boolean hasContext = addressId != null || lat != null || lng != null;
        if (hasContext) {
            LocationContext context = contexts.resolveForDiscovery(lat, lng, addressId);
            MerchantLocationEntity nearest = offersByLocation.entrySet().stream()
                    .filter(entry -> hasAvailableOffer(entry.getValue()))
                    .map(entry -> locationsById.get(entry.getKey()))
                    .filter(java.util.Objects::nonNull)
                    .min(buyableFirst.thenComparingDouble(location -> distanceMeters(context.point(), location.getGeoPoint()))
                            .thenComparing(MerchantLocationEntity::getId))
                    .orElseThrow(CatalogDetailService::notFound);
            return new Resolution(nearest, distanceMeters(context.point(), nearest.getGeoPoint()), context.source());
        }
        MerchantLocationEntity fallback = offersByLocation.entrySet().stream()
                .filter(entry -> hasAvailableOffer(entry.getValue()))
                .map(entry -> locationsById.get(entry.getKey()))
                .filter(java.util.Objects::nonNull)
                .min(buyableFirst.thenComparing(MerchantLocationEntity::getCreatedAt).thenComparing(MerchantLocationEntity::getId))
                .orElseThrow(CatalogDetailService::notFound);
        return new Resolution(fallback, null, LocationResolutionSource.DEFAULT_MERCHANT_LOCATION);
    }

    private List<PublicMediaResponse> media(UUID itemId) {
        var assets = mediaUrls.catalogVideoEnabled() ? itemMedia.findAllGalleryAssociationsByCatalogItemId(itemId).stream()
                .map(vn.covie.catalog.model.CatalogItemMediaEntity::getMediaAsset).toList() : itemMedia.findAllMediaAssetsByCatalogItemId(itemId);
        return assets.stream()
                .filter(asset -> asset.getMediaStatus() == MediaStatus.READY)
                .filter(mediaUrls::includeCatalogMedia)
                .map(asset -> new PublicMediaResponse(asset.getId(), asset.getMimeType(), mediaUrls.publicItemMedia(itemId, asset),vn.covie.media.api.dto.CatalogVideoMetadata.from(asset)))
                .toList();
    }

    private List<PublicOptionGroupResponse> optionGroups(UUID itemId) {
        List<OptionGroupEntity> groups = optionGroups.findAllByCatalogItemIdOrderBySortOrderAscIdAsc(itemId);
        Map<UUID, List<OptionValueEntity>> valuesByGroup = new HashMap<>();
        if (!groups.isEmpty()) {
            for (OptionValueEntity value : optionValues.findAllByOptionGroupIdInOrderBySortOrderAscIdAsc(
                    groups.stream().map(OptionGroupEntity::getId).toList())) {
                valuesByGroup.computeIfAbsent(value.getOptionGroupId(), unused -> new ArrayList<>()).add(value);
            }
        }
        return groups.stream().map(group -> new PublicOptionGroupResponse(group.getId(), group.getName(),
                valuesByGroup.getOrDefault(group.getId(), List.of()).stream()
                        .map(value -> new PublicOptionValueResponse(value.getId(), value.getValue())).toList())).toList();
    }

    private List<PublicVariantResponse> variantResponses(List<VariantEntity> activeVariants,
            List<LocationVariantEntity> visibleOffers, UUID resolvedLocationId, UUID merchantId, UUID itemId,
            Map<UUID, Long> availableStock, vn.covie.catalog.model.CatalogItemType type, boolean canFulfill) {
        Map<UUID, LocationVariantEntity> offersAtResolvedLocation = new HashMap<>();
        for (LocationVariantEntity offer : visibleOffers) {
            if (resolvedLocationId.equals(offer.getMerchantLocationId())) {
                offersAtResolvedLocation.put(offer.getVariantId(), offer);
            }
        }
        Map<UUID,Money> buyablePrices=new HashMap<>();
        offersAtResolvedLocation.forEach((variantId,offer) -> {
            if (canFulfill && isBuyable(type, offer, availableStock))
                buyablePrices.put(variantId,new Money(offer.getPrice(),offer.getCurrencyCode()));
        });
        var salePrices=deals==null ? Map.<UUID,vn.covie.promotions.application.DealService.ItemPromotion>of()
                : deals.salePrices(merchantId,itemId,buyablePrices);
        Map<UUID, List<UUID>> optionValuesByVariant = new HashMap<>();
        if (!activeVariants.isEmpty()) {
            for (var association : variantOptions.findAllByIdVariantIdIn(
                    activeVariants.stream().map(VariantEntity::getId).toList())) {
                optionValuesByVariant.computeIfAbsent(association.getId().getVariantId(), unused -> new ArrayList<>())
                        .add(association.getId().getOptionValueId());
            }
        }
        return activeVariants.stream().map(variant -> {
            LocationVariantEntity offer = offersAtResolvedLocation.get(variant.getId());
            Long stock = offer != null && offer.getInventoryMode() == vn.covie.catalog.model.InventoryMode.TRACKED
                    ? availableStock.getOrDefault(offer.getId(), 0L) : null;
            PublicOfferResponse publicOffer = offer == null ? null : new PublicOfferResponse(offer.getId(),
                    canFulfill && isBuyable(type, offer, availableStock), new Money(offer.getPrice(), offer.getCurrencyCode()), offer.getPreparationTimeMinutes(), stock,salePrices.get(variant.getId()));
            List<UUID> optionValueIds = optionValuesByVariant.getOrDefault(variant.getId(), List.of());
            return new PublicVariantResponse(variant.getId(), variant.getVariantName(), variant.isDefaultVariant(),
                    optionValueIds, publicOffer);
        }).toList();
    }

    private Map<UUID, Long> availableStock(List<LocationVariantEntity> visibleOffers) {
        var trackedOfferIds = visibleOffers.stream()
                .filter(offer -> offer.getInventoryMode() == vn.covie.catalog.model.InventoryMode.TRACKED)
                .map(LocationVariantEntity::getId).toList();
        Map<UUID, Long> stock = new HashMap<>();
        if (!trackedOfferIds.isEmpty()) {
            for (var balance : inventoryBalances.findAllById(trackedOfferIds)) {
                stock.put(balance.getLocationVariantId(), Math.max(0L, balance.availableQuantity()));
            }
        }
        return stock;
    }

    private static boolean isBuyable(vn.covie.catalog.model.CatalogItemType type, LocationVariantEntity offer, Map<UUID, Long> availableStock) {
        if (!offer.isAvailable()) return false;
        // Services intentionally have no inventory_mode or inventory balance. Branch service capability is checked separately.
        if (type == vn.covie.catalog.model.CatalogItemType.SERVICE) return offer.getInventoryMode() == null;
        return type == vn.covie.catalog.model.CatalogItemType.PRODUCT && (offer.getInventoryMode() == vn.covie.catalog.model.InventoryMode.UNTRACKED
                || (offer.getInventoryMode() == vn.covie.catalog.model.InventoryMode.TRACKED
                    && availableStock.getOrDefault(offer.getId(), 0L) > 0));
    }

    private static boolean canFulfill(vn.covie.catalog.model.CatalogItemType type, MerchantLocationEntity location) {
        return type != vn.covie.catalog.model.CatalogItemType.SERVICE || location.isServiceEnabled();
    }

    private static boolean hasAvailableOffer(List<LocationVariantEntity> locationOffers) {
        return locationOffers != null && locationOffers.stream().anyMatch(LocationVariantEntity::isAvailable);
    }

    private static double distanceMeters(Point first, Point second) {
        double lat1 = Math.toRadians(first.getY());
        double lng1 = Math.toRadians(first.getX());
        double lat2 = Math.toRadians(second.getY());
        double lng2 = Math.toRadians(second.getX());
        double fMean = (lat1 + lat2) / 2d;
        double gHalf = (lat1 - lat2) / 2d;
        double lHalf = (lng1 - lng2) / 2d;
        double sinG = Math.sin(gHalf);
        double cosG = Math.cos(gHalf);
        double sinF = Math.sin(fMean);
        double cosF = Math.cos(fMean);
        double sinL = Math.sin(lHalf);
        double cosL = Math.cos(lHalf);
        double s = sinG * sinG * cosL * cosL + cosF * cosF * sinL * sinL;
        double c = cosG * cosG * cosL * cosL + sinF * sinF * sinL * sinL;
        double w = Math.atan2(Math.sqrt(s), Math.sqrt(c));
        if (w == 0d) {
            return 0d;
        }
        double d = 2d * w * WGS84_SEMI_MAJOR_METERS;
        if (s == 0d || c == 0d) {
            return d;
        }
        double r = Math.sqrt(s * c) / w;
        double h1 = (3d * r - 1d) / (2d * c);
        double h2 = (3d * r + 1d) / (2d * s);
        return d * (1d + WGS84_FLATTENING * (h1 * sinF * sinF * cosG * cosG - h2 * cosF * cosF * sinG * sinG));
    }

    private static ApiException notFound() {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
    }

    private record Resolution(MerchantLocationEntity location, Double distanceMeters, LocationResolutionSource source) {}
}
