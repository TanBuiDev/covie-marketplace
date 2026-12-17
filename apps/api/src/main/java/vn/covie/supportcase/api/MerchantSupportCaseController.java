package vn.covie.supportcase.api;

import io.swagger.v3.oas.annotations.Parameter;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.shared.idempotency.IdempotencyExecutor;
import vn.covie.supportcase.application.SupportCaseService;
import vn.covie.supportcase.application.SupportCaseService.SellerRespondRequest;
import vn.covie.supportcase.application.SupportCaseService.SupportCaseDetailResponse;
import vn.covie.supportcase.application.SupportCaseService.SupportCaseSummaryResponse;

@RestController
@RequestMapping("/api/v1/merchants/{merchantId}/support-cases")
public class MerchantSupportCaseController {
    private final SupportCaseService cases;
    private final CurrentActorProvider actors;
    private final IdempotencyExecutor idempotency;

    public MerchantSupportCaseController(
            SupportCaseService cases,
            CurrentActorProvider actors,
            IdempotencyExecutor idempotency) {
        this.cases = cases;
        this.actors = actors;
        this.idempotency = idempotency;
    }

    @GetMapping
    public ResponseEntity<List<SupportCaseSummaryResponse>> list(@PathVariable UUID merchantId) {
        return noStore(cases.listForMerchant(merchantId));
    }

    @GetMapping("/{caseId}")
    public ResponseEntity<SupportCaseDetailResponse> detail(
            @PathVariable UUID merchantId,
            @PathVariable UUID caseId) {
        return noStore(cases.getForMerchant(merchantId, caseId));
    }

    @PostMapping("/{caseId}/respond")
    public ResponseEntity<SupportCaseDetailResponse> respond(
            @PathVariable UUID merchantId,
            @PathVariable UUID caseId,
            @Parameter(required = true) @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @RequestBody SellerRespondRequest request) {
        var actor = actors.currentActor();
        SupportCaseDetailResponse result = idempotency.execute(
                actor.userId(),
                "merchant.support-case.respond:" + merchantId + ":" + caseId,
                key,
                request,
                HttpStatus.OK.value(),
                SupportCaseDetailResponse.class,
                () -> cases.sellerRespond(merchantId, caseId, request));
        return noStore(result);
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }
}
