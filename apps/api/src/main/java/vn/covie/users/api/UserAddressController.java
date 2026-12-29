package vn.covie.users.api;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.users.api.dto.CreateUserAddressRequest;
import vn.covie.users.api.dto.UpdateUserAddressRequest;
import vn.covie.users.api.dto.UserAddressResponse;
import vn.covie.users.application.UserAddressService;

@RestController
@RequestMapping("/api/v1/me/addresses")
@Tag(name = "Saved addresses")
@SecurityRequirement(name = "bearerAuth")
public class UserAddressController {
    private final UserAddressService addresses;

    public UserAddressController(UserAddressService addresses) { this.addresses = addresses; }

    @GetMapping @Operation(summary = "List saved addresses")
    public ResponseEntity<List<UserAddressResponse>> active(@RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(addresses.active().stream().map(UserAddressResponse::from).toList());
    }
    @GetMapping("/{addressId}")
    public ResponseEntity<UserAddressResponse> get(@PathVariable UUID addressId, @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(UserAddressResponse.from(addresses.get(addressId)));
    }
    @PostMapping @Operation(summary = "Create a saved address", description = "Browser mutations use X-CSRF-Token.")
    public ResponseEntity<UserAddressResponse> create(@Valid @RequestBody CreateUserAddressRequest request,
            @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(UserAddressResponse.from(addresses.create(request)));
    }
    @PatchMapping("/{addressId}")
    public ResponseEntity<UserAddressResponse> update(@PathVariable UUID addressId, @Valid @RequestBody UpdateUserAddressRequest request,
            @RequestHeader(value = "X-Address-Owner", required = false) UUID owner,
            @RequestHeader(value = "If-Match", required = false) String ifMatch) {
        addresses.assertOwner(owner);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(UserAddressResponse.from(addresses.update(addressId, request, ifMatch == null ? null : vn.covie.shared.concurrency.VersionPrecondition.parseRequired(ifMatch))));
    }
    @DeleteMapping("/{addressId}")
    public ResponseEntity<Void> delete(@PathVariable UUID addressId, @RequestHeader(value = "X-Address-Owner", required = false) UUID owner) {
        addresses.assertOwner(owner); addresses.delete(addressId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
}
