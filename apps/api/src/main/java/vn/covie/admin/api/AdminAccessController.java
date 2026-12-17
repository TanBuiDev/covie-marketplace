package vn.covie.admin.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.covie.admin.application.AdminAccessGroupService;
import vn.covie.admin.application.AdminAccessGroupService.AdminGroupMemberResponse;
import vn.covie.admin.application.AdminAccessGroupService.FixedGroupDefinition;
import vn.covie.admin.application.AdminAccessGroupService.MyAdminAccessResponse;
import vn.covie.admin.security.AdminGroup;

@RestController
@RequestMapping("/api/v1/admin/access")
public class AdminAccessController {
    private final AdminAccessGroupService service;

    public AdminAccessController(AdminAccessGroupService service) {
        this.service = service;
    }

    @GetMapping("/me")
    public ResponseEntity<MyAdminAccessResponse> myAccess() {
        return noStore(service.myAccess());
    }

    @GetMapping("/definitions")
    public ResponseEntity<List<FixedGroupDefinition>> definitions() {
        return noStore(service.fixedGroupDefinitions());
    }

    @GetMapping("/groups")
    public ResponseEntity<List<AdminGroupMemberResponse>> listGroups() {
        return noStore(service.listMembers());
    }

    @PutMapping("/groups/{userId}")
    public ResponseEntity<AdminGroupMemberResponse> assignGroups(
            @PathVariable UUID userId,
            @Valid @RequestBody AssignAdminGroupsRequest request) {
        return noStore(service.assignGroups(userId, request.groups(), request.reason()));
    }

    @DeleteMapping("/groups/{userId}")
    public ResponseEntity<Void> clearGroups(
            @PathVariable UUID userId,
            @RequestParam(required = false) String reason) {
        service.clearGroups(userId, reason);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore().cachePrivate()).build();
    }

    private static <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
    }

    public record AssignAdminGroupsRequest(@NotEmpty Set<AdminGroup> groups, String reason) {}
}
