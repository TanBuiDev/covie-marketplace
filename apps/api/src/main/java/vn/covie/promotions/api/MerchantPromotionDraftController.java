package vn.covie.promotions.api;

import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.promotions.application.MerchantPromotionDraftService;
import vn.covie.promotions.application.MerchantPromotionDraftService.PromotionDraftRequest;
import vn.covie.promotions.application.MerchantPromotionDraftService.PromotionDraftResponse;

@RestController
@RequestMapping("/api/v1/merchants/{merchantId}/promotion-drafts")
public class MerchantPromotionDraftController {
    private final MerchantPromotionDraftService service;

    public MerchantPromotionDraftController(MerchantPromotionDraftService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<PromotionDraftResponse>> list(@PathVariable UUID merchantId) {
        return noStore(service.listForMerchant(merchantId));
    }

    @PostMapping
    public ResponseEntity<PromotionDraftResponse> create(
            @PathVariable UUID merchantId,
            @RequestBody PromotionDraftRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(service.create(merchantId, request));
    }

    @PutMapping("/{draftId}")
    public ResponseEntity<PromotionDraftResponse> update(
            @PathVariable UUID merchantId,
            @PathVariable UUID draftId,
            @RequestBody PromotionDraftRequest request) {
        return noStore(service.update(merchantId, draftId, request));
    }

    @DeleteMapping("/{draftId}")
    public ResponseEntity<Void> delete(@PathVariable UUID merchantId, @PathVariable UUID draftId) {
        service.delete(merchantId, draftId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore().cachePrivate()).build();
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }
}
