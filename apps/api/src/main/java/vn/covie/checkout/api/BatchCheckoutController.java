package vn.covie.checkout.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.auth.security.CurrentActorProvider;
import vn.covie.checkout.api.dto.*;
import vn.covie.checkout.application.BatchCheckoutService;
import vn.covie.shared.idempotency.IdempotencyExecutor;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1/checkouts/batch")
public class BatchCheckoutController {
    private static final String OPERATION = "CHECKOUT_BATCH_COMMIT";
    private final CurrentActorProvider actors;
    private final IdempotencyExecutor idempotency;
    private final BatchCheckoutService batches;

    public BatchCheckoutController(CurrentActorProvider actors, IdempotencyExecutor idempotency,
            BatchCheckoutService batches) {
        this.actors=actors; this.idempotency=idempotency; this.batches=batches;
    }

    @ApiResponse(responseCode="201", description="All selected orders created, or replay of the original receipt",
            content=@Content(schema=@Schema(implementation=BatchCheckoutCommitResponse.class)))
    @Operation(operationId="commitCheckoutBatch")
    @PostMapping("/commit")
    public ResponseEntity<BatchCheckoutCommitResponse> commit(
            @Parameter(required=true, schema=@Schema(type="string",format="uuid"))
            @RequestHeader(value="Idempotency-Key",required=false) String header,
            @Valid @RequestBody BatchCheckoutCommitRequest request) {
        String key=key(header);
        UUID user=actors.currentActor().userId();
        var result=idempotency.execute(user,OPERATION,key,request,201,BatchCheckoutCommitResponse.class,
                () -> batches.commit(user,request));
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore().cachePrivate()).body(result);
    }

    @ApiResponse(responseCode="200", description="Completed receipt for this buyer and request",
            content=@Content(schema=@Schema(implementation=BatchCheckoutCommitResponse.class)))
    @ApiResponse(responseCode="202", description="Request is still being processed", content=@Content)
    @ApiResponse(responseCode="404", description="No completed receipt is visible for this buyer and request", content=@Content)
    @Operation(operationId="getCheckoutBatchReceipt")
    @GetMapping("/result")
    public ResponseEntity<BatchCheckoutCommitResponse> result(
            @Parameter(required=true, schema=@Schema(type="string",format="uuid"))
            @RequestHeader(value="Idempotency-Key",required=false) String header) {
        var result=idempotency.lookup(actors.currentActor().userId(),OPERATION,key(header),BatchCheckoutCommitResponse.class);
        var status=result.inFlight()?HttpStatus.ACCEPTED:result.response()==null?HttpStatus.NOT_FOUND:HttpStatus.OK;
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore().cachePrivate()).body(result.response());
    }

    private static String key(String raw) {
        if(raw==null || raw.isBlank()) throw new ApiException(ErrorCode.IDEMPOTENCY_KEY_REQUIRED,HttpStatus.BAD_REQUEST,
                "Idempotency-Key is required.");
        try {
            UUID id=UUID.fromString(raw);
            if(!id.toString().equalsIgnoreCase(raw)) throw new IllegalArgumentException();
            return id.toString();
        } catch (IllegalArgumentException invalid) {
            throw new ApiException(ErrorCode.CHECKOUT_SOURCE_INVALID,HttpStatus.BAD_REQUEST,"Idempotency-Key must be a UUID.");
        }
    }
}
