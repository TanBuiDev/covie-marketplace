package vn.covie.promotions.api;

import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.promotions.application.MerchantPromotionDraftService;
import vn.covie.promotions.application.MerchantPromotionDraftService.PromotionDraftResponse;

@RestController
@RequestMapping("/api/v1/admin/promotion-drafts")
public class AdminPromotionDraftController {
    private final MerchantPromotionDraftService service;

    public AdminPromotionDraftController(MerchantPromotionDraftService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<PromotionDraftResponse>> listAll() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(service.listForAdmin());
    }
}
