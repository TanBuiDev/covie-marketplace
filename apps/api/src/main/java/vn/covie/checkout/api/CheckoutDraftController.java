package vn.covie.checkout.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.checkout.application.CheckoutDraftService;
import vn.covie.checkout.model.FulfillmentMethod;
import vn.covie.shared.commerce.PaymentMethod;

/** Resumes buyer choices only, never prices, address snapshots, or checkout tokens. */
@RestController
@RequestMapping("/api/v1/me/checkout-drafts")
public class CheckoutDraftController {
    private final CheckoutDraftService drafts;
    public CheckoutDraftController(CheckoutDraftService drafts) { this.drafts = drafts; }

    @GetMapping("/{draftId}")
    public ResponseEntity<Snapshot> get(@RequestHeader(value = "X-Checkout-Draft-Owner", required = false) UUID owner,
                                         @PathVariable UUID draftId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(drafts.get(requireOwner(owner), draftId));
    }

    @PutMapping("/{draftId}")
    public ResponseEntity<Snapshot> save(@RequestHeader(value = "X-Checkout-Draft-Owner", required = false) UUID owner,
                                          @PathVariable UUID draftId, @Valid @RequestBody Update request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(drafts.save(requireOwner(owner), draftId, request.revision(), request.draft()));
    }

    @DeleteMapping("/{draftId}")
    public ResponseEntity<Void> delete(@RequestHeader(value = "X-Checkout-Draft-Owner", required = false) UUID owner,
                                       @PathVariable UUID draftId,
                                       @RequestHeader(value = "X-Checkout-Draft-Revision", required = false) UUID revision) {
        drafts.delete(requireOwner(owner), draftId, revision);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    private UUID requireOwner(UUID owner) {
        if (owner == null) throw new vn.covie.shared.web.ApiException(vn.covie.shared.web.ErrorCode.MALFORMED_REQUEST,
                org.springframework.http.HttpStatus.BAD_REQUEST, "Checkout draft owner is required.");
        return owner;
    }
    public record Group(
            @NotNull UUID cartId,
            @NotNull @Size(max = 100) List<@NotNull UUID> cartItemIds,
            @Size(max = 100) String voucherCode,
            FulfillmentMethod fulfillmentMethod,
            PaymentMethod paymentMethod,
            Instant appointmentStart,
            @Size(max = 500) String buyerNote,
            UUID addressId) {}
    // Need-based checkout is a single source, not a cart group.
    public record Need(
            @NotNull UUID needRequestId, @NotNull UUID needResponseItemId,
            FulfillmentMethod fulfillmentMethod, PaymentMethod paymentMethod,
            Instant appointmentStart, @Size(max = 500) String buyerNote) {}
    public record Draft(UUID addressId, @NotNull @Size(max = 20) List<@NotNull @Valid Group> groups, @Valid Need need) {}
    public record Update(UUID revision, @NotNull @Valid Draft draft) {}
    public record Snapshot(UUID revision, Draft draft) {}
}
