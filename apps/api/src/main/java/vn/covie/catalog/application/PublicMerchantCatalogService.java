package vn.covie.catalog.application;

import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import vn.covie.catalog.api.dto.discovery.CursorPageResponse;
import vn.covie.catalog.api.dto.publicview.PublicMediaResponse;
import vn.covie.catalog.api.dto.publicview.PublicMerchantCatalogCursor;
import vn.covie.catalog.api.dto.publicview.PublicMerchantCatalogItemResponse;
import vn.covie.catalog.api.dto.publicview.PublicMerchantCatalogResponse;
import vn.covie.catalog.persistence.PublicMerchantCatalogRepository;
import vn.covie.media.application.MediaUrlResolver;
import vn.covie.shared.money.Money;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class PublicMerchantCatalogService {
    private static final int DEFAULT_LIMIT = 12;
    private static final int MAX_LIMIT = 50;

    private final PublicMerchantViewService merchants;
    private final PublicMerchantCatalogRepository repository;
    private final MediaUrlResolver urls;
    private vn.covie.promotions.application.DealService deals;
    @org.springframework.beans.factory.annotation.Autowired public void setDealPricing(
            @org.springframework.context.annotation.Lazy vn.covie.promotions.application.DealService deals) { this.deals=deals; }
    private final PublicMerchantCatalogCursorCodec cursors = new PublicMerchantCatalogCursorCodec();

    public PublicMerchantCatalogService(PublicMerchantViewService merchants,
            PublicMerchantCatalogRepository repository, MediaUrlResolver urls) {
        this.merchants = merchants;
        this.repository = repository;
        this.urls = urls;
    }

    public PublicMerchantCatalogResponse list(UUID merchantId, Integer requestedLimit, String encodedCursor) {
        merchants.requireVisible(merchantId);
        int limit = requestedLimit == null ? DEFAULT_LIMIT : requestedLimit;
        if (limit < 1 || limit > MAX_LIMIT) {
            throw invalid("Catalog page limit is invalid.");
        }
        PublicMerchantCatalogCursor cursor = cursors.decode(encodedCursor, merchantId);
        List<PublicMerchantCatalogRepository.Row> rows = repository.findItems(merchantId, cursor, limit + 1);
        boolean hasMore = rows.size() > limit;
        List<PublicMerchantCatalogRepository.Row> pageRows = hasMore ? rows.subList(0, limit) : rows;
        List<PublicMerchantCatalogItemResponse> items = withPromotions(merchantId,pageRows);
        String nextCursor = hasMore ? cursors.encode(cursorOf(pageRows.getLast()), merchantId) : null;
        return new PublicMerchantCatalogResponse(new CursorPageResponse<>(items, hasMore, nextCursor));
    }

    public List<PublicMerchantCatalogItemResponse> selected(UUID merchantId, List<UUID> ids) {
        merchants.requireVisible(merchantId);
        return repository.selected(merchantId, ids).stream().map(this::response).toList();
    }

    public List<PublicMerchantCatalogItemResponse> selectedWithPromotions(UUID merchantId,List<UUID> ids) {
        merchants.requireVisible(merchantId);
        return withPromotions(merchantId,repository.selected(merchantId,ids));
    }
    private List<PublicMerchantCatalogItemResponse> withPromotions(UUID merchantId,List<PublicMerchantCatalogRepository.Row> rows) {
        // Showcase collections can contain more than one page; cap each batch at 50.
        java.util.Map<UUID,vn.covie.promotions.application.DealService.ListingPromotion> promotions=new java.util.HashMap<>();
        if(deals!=null) for(int i=0;i<rows.size();i+=50){
            promotions.putAll(deals.listingPromotions(rows.subList(i,Math.min(i+50, rows.size())).stream().filter(PublicMerchantCatalogRepository.Row::inStock)
                .map(row->new vn.covie.promotions.application.DealService.SummaryCandidate(
                    row.itemId(),merchantId,row.locationId(),new Money(row.price(),row.currencyCode()))).toList()));
        }
        return rows.stream().map(row->response(row,promotions.get(row.itemId()))).toList();
    }

    public record PromoProduct(PublicMerchantCatalogItemResponse item, UUID variantId, String variantName, UUID locationId) {}

    public List<PromoProduct> promotable(UUID merchantId, UUID locationId, List<UUID> ids) {
        merchants.requireVisible(merchantId);
        return repository.promotable(merchantId, locationId, ids, 12).stream()
                .map(r -> new PromoProduct(response(r.item()), r.variantId(), r.variantName(), r.locationId())).toList();
    }

    private PublicMerchantCatalogItemResponse response(PublicMerchantCatalogRepository.Row row) {
        return response(row,null);
    }
    private PublicMerchantCatalogItemResponse response(PublicMerchantCatalogRepository.Row row,
            vn.covie.promotions.application.DealService.ListingPromotion promo) {
        PublicMediaResponse primaryMedia = row.primaryMediaId() == null ? null : new PublicMediaResponse(
                row.primaryMediaId(), row.primaryMediaMimeType(), urls.publicCatalogImage(row.itemId(), row.primaryMediaId(), row.primaryMediaStorageKey()));
        return new PublicMerchantCatalogItemResponse(row.itemId(), row.itemType(), row.listingKind(), row.name(),
                row.slug(), primaryMedia, new Money(row.price(), row.currencyCode()),
                promo==null?row.variantId():promo.variantId(),promo==null?row.locationId():promo.locationId(),
                row.inStock(),promo==null?null:promo.promotion());
    }

    private static PublicMerchantCatalogCursor cursorOf(PublicMerchantCatalogRepository.Row row) {
        return new PublicMerchantCatalogCursor(row.createdAt(), row.itemId());
    }

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.CATALOG_FILTER_INVALID, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
}
