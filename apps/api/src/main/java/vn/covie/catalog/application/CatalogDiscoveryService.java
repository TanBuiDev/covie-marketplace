package vn.covie.catalog.application;

import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import vn.covie.catalog.api.dto.discovery.CatalogCursor;
import vn.covie.catalog.api.dto.discovery.CatalogDiscoveryQuery;
import vn.covie.catalog.api.dto.discovery.CatalogDiscoveryResponse;
import vn.covie.catalog.api.dto.discovery.CatalogItemSummaryResponse;
import vn.covie.catalog.api.dto.discovery.CatalogSort;
import vn.covie.catalog.api.dto.publicview.PublicMediaResponse;
import vn.covie.catalog.api.dto.publicview.PublicMerchantSummary;
import vn.covie.catalog.api.dto.publicview.ResolvedMerchantLocationResponse;
import vn.covie.catalog.persistence.CatalogDiscoveryRepository;
import vn.covie.location.application.LocationContext;
import vn.covie.location.application.LocationContextResolver;
import vn.covie.media.application.MediaUrlResolver;
import vn.covie.shared.money.Money;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class CatalogDiscoveryService {
    private static final int DEFAULT_RADIUS_METERS = 5_000;
    private static final int MIN_RADIUS_METERS = 100;
    private static final int MAX_RADIUS_METERS = 50_000;
    private static final int DEFAULT_LIMIT = 20;
    private static final int MAX_LIMIT = 50;

    private final CatalogDiscoveryRepository repository;
    private final LocationContextResolver contexts;
    private final CatalogCursorCodec cursors;
    private final AppClock clock;
    private final MediaUrlResolver urls;
    private vn.covie.promotions.application.DealService deals;
    @org.springframework.beans.factory.annotation.Autowired public void setDealPricing(vn.covie.promotions.application.DealService deals) { this.deals=deals; }

    public CatalogDiscoveryService(CatalogDiscoveryRepository repository, LocationContextResolver contexts,
            AppClock clock, MediaUrlResolver urls) {
        this.repository = repository;
        this.contexts = contexts;
        this.clock = clock;
        this.urls = urls;
        this.cursors = new CatalogCursorCodec();
    }

    public CatalogDiscoveryResponse discover(CatalogDiscoveryQuery requested) {
        return discover(requested, null);
    }

    public CatalogDiscoveryResponse discover(CatalogDiscoveryQuery requested, Integer page) {
        return discover(requested, page, null);
    }

    public CatalogDiscoveryResponse discover(CatalogDiscoveryQuery requested, Integer page, String rawAsOf) {
        CatalogDiscoveryQuery query = normalize(requested);
        java.time.Instant now = clock.now();
        java.time.Instant cutoff = null;
        if (query.sort() == CatalogSort.DISCOVERY) {
            if (page == null || query.q() != null || query.cursor() != null) {
                throw invalid("Discovery ordering requires numbered browsing without a query or cursor.");
            }
            cutoff = discoveryCutoff(rawAsOf, now);
        } else if (rawAsOf != null) {
            throw invalid("The discovery cutoff is only valid for discovery ordering.");
        }
        if (page != null && (page < 1 || query.cursor() != null)) {
            throw invalid("Numbered pagination requires a positive page and no cursor.");
        }
        LocationContext context = contexts.resolveForDiscovery(query.lat(), query.lng(), query.addressId());
        if (page != null) {
            var result = repository.findNumbered(query, context, page, now, cutoff);
            long totalPages = Math.ceilDiv(result.totalItems(), (long) query.limit());
            int effectivePage = (int) Math.min(page, Math.max(1L, totalPages));
            var items = summaries(result.rows(), context);
            return new CatalogDiscoveryResponse(new CatalogDiscoveryResponse.Page(items, effectivePage < totalPages,
                    null, effectivePage, query.limit(), result.totalItems(), totalPages, cutoff));
        }
        String scope = scope(query, context);
        CatalogCursor cursor = cursors.decode(query.cursor(), query.sort(), scope);
        List<CatalogDiscoveryRepository.Row> rows = repository.find(query, context, cursor, now);
        boolean hasMore = rows.size() > query.limit();
        List<CatalogDiscoveryRepository.Row> pageRows = hasMore ? rows.subList(0, query.limit()) : rows;
        List<CatalogItemSummaryResponse> items = summaries(pageRows,context);
        String nextCursor = hasMore ? cursors.encode(cursorOf(pageRows.getLast(), query.sort()), scope) : null;
        return new CatalogDiscoveryResponse(new CatalogDiscoveryResponse.Page(items, hasMore, nextCursor, null, null, null, null, null));
    }

    static java.time.Instant discoveryCutoff(String raw, java.time.Instant now) {
        if (raw == null) return now.truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        if (raw.length() > 40) throw invalid("Invalid discovery cutoff.");
        try {
            var cutoff = java.time.Instant.parse(raw);
            if (cutoff.isBefore(java.time.Instant.EPOCH) || cutoff.isAfter(now)) throw invalid("Invalid discovery cutoff.");
            return cutoff.truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        } catch (java.time.format.DateTimeParseException ex) {
            throw invalid("Invalid discovery cutoff.");
        }
    }

    private CatalogDiscoveryQuery normalize(CatalogDiscoveryQuery query) {
        int radius = query.radiusMeters() == null ? DEFAULT_RADIUS_METERS : query.radiusMeters();
        int limit = query.limit() == null ? DEFAULT_LIMIT : query.limit();
        if (radius < MIN_RADIUS_METERS || radius > MAX_RADIUS_METERS || limit < 1 || limit > MAX_LIMIT
                || nonNegative(query.minPrice()) || nonNegative(query.maxPrice())
                || (query.minPrice() != null && query.maxPrice() != null && query.minPrice() > query.maxPrice())) {
            throw invalid("Catalog discovery filters are invalid.");
        }
        String term = query.q() == null || query.q().isBlank() ? null : query.q().trim();
        CatalogSort sort = query.sort() == null ? (term == null ? CatalogSort.DISTANCE : CatalogSort.RELEVANCE) : query.sort();
        if (sort == CatalogSort.RELEVANCE && term == null) {
            throw invalid("Relevance sorting requires a search query.");
        }
        return new CatalogDiscoveryQuery(term, query.type(), query.listingKind(), query.categoryId(), query.lat(), query.lng(),
                query.addressId(), radius, Boolean.TRUE.equals(query.pickup()), Boolean.TRUE.equals(query.openNow()),
                query.minPrice(), query.maxPrice(), sort, limit, query.cursor(), Boolean.TRUE.equals(query.canServe()),
                query.shipping());
    }

    private static boolean nonNegative(Long price) {
        return price != null && price < 0;
    }

    private List<CatalogItemSummaryResponse> summaries(List<CatalogDiscoveryRepository.Row> rows,LocationContext context) {
        var promotions=deals==null ? java.util.Map.<java.util.UUID,vn.covie.promotions.application.DealService.ListingPromotion>of()
                : deals.listingPromotions(rows.stream().filter(CatalogDiscoveryRepository.Row::inStock).map(row->new vn.covie.promotions.application.DealService.SummaryCandidate(
                    row.itemId(),row.merchantId(),row.locationId(),new Money(row.minPrice(),row.currencyCode()))).toList());
        return rows.stream().map(row->summary(row,context,promotions.get(row.itemId()))).toList();
    }

    private CatalogItemSummaryResponse summary(CatalogDiscoveryRepository.Row row, LocationContext context,
            vn.covie.promotions.application.DealService.ListingPromotion promo) {
        PublicMediaResponse primaryMedia = row.primaryMediaId() == null ? null : new PublicMediaResponse(row.primaryMediaId(),
                row.primaryMediaMimeType(), urls.publicCatalogImage(row.itemId(), row.primaryMediaId(), row.primaryMediaStorageKey()));
        return new CatalogItemSummaryResponse(row.itemId(), row.itemType(), row.listingKind(), row.name(), row.slug(), primaryMedia,
                new PublicMerchantSummary(row.merchantId(), row.merchantName(), row.merchantSlug()),
                new ResolvedMerchantLocationResponse(row.locationId(), row.locationName(), row.addressText(),
                        (double) row.distanceMeters(), context.source()),
                new Money(row.minPrice(), row.currencyCode()),promo==null?row.variantId():promo.variantId(),
                promo==null?row.locationId():promo.locationId(),row.inStock(),promo==null?null:promo.promotion());
    }

    private static CatalogCursor cursorOf(CatalogDiscoveryRepository.Row row, CatalogSort sort) {
        return switch (sort) {
            case DISCOVERY -> throw invalid("Discovery ordering uses numbered pages.");
            case RELEVANCE -> new CatalogCursor(sort, row.rank(), row.distanceMeters(), null, null, row.itemId());
            case DISTANCE -> new CatalogCursor(sort, null, row.distanceMeters(), null, null, row.itemId());
            case PRICE_ASC, PRICE_DESC -> new CatalogCursor(sort, null, null, row.minPrice(), null, row.itemId());
            case NEWEST -> new CatalogCursor(sort, null, null, null, row.createdAt(), row.itemId());
        };
    }

    private static String scope(CatalogDiscoveryQuery query, LocationContext context) {
        return String.join("|", String.valueOf(context.point().getY()), String.valueOf(context.point().getX()),
                String.valueOf(query.q()), String.valueOf(query.type()), String.valueOf(query.listingKind()),
                String.valueOf(query.categoryId()), String.valueOf(query.radiusMeters()), String.valueOf(query.pickup()),
                String.valueOf(query.openNow()), String.valueOf(query.minPrice()), String.valueOf(query.maxPrice()),
                String.valueOf(query.sort()), String.valueOf(query.canServe()), String.valueOf(query.shipping()));
    }

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.CATALOG_FILTER_INVALID, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
}
