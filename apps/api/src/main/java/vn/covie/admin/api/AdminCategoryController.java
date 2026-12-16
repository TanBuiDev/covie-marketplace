package vn.covie.admin.api;

import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.catalog.application.CategoryAdminCommandService;
import vn.covie.catalog.application.CategoryAdminCommandService.*;
import vn.covie.catalog.application.CategoryQueryService;

@RestController
@RequestMapping("/api/v1/admin/categories")
public class AdminCategoryController {
    private final AdminAccessPolicy access;
    private final CategoryAdminCommandService service;

    public AdminCategoryController(AdminAccessPolicy access, CategoryAdminCommandService service) {
        this.access = access;
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<List<AdminCategorySummary>> list() {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.listAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<AdminCategoryDetail> detail(@PathVariable UUID id) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.getDetail(id));
    }

    @PostMapping
    public ResponseEntity<AdminCategorySummary> create(@RequestBody CreateCategoryRequest req) {
        access.requireAdmin();
        AdminCategorySummary created = service.createCategory(req);
        return ResponseEntity.created(URI.create("/api/v1/admin/categories/" + created.id()))
                .header("Cache-Control", "private, no-store")
                .body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<AdminCategorySummary> update(@PathVariable UUID id, @RequestBody UpdateCategoryRequest req) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.updateCategory(id, req));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        access.requireAdmin();
        service.deleteCategory(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{categoryId}/attributes")
    public ResponseEntity<CategoryQueryService.AttributeDefinition> createAttribute(
            @PathVariable UUID categoryId, @RequestBody CreateAttributeRequest req) {
        access.requireAdmin();
        CategoryQueryService.AttributeDefinition created = service.createAttribute(categoryId, req);
        return ResponseEntity.created(URI.create("/api/v1/admin/categories/attributes/" + created.id()))
                .header("Cache-Control", "private, no-store")
                .body(created);
    }

    @PutMapping("/attributes/{attrId}")
    public ResponseEntity<CategoryQueryService.AttributeDefinition> updateAttribute(
            @PathVariable UUID attrId, @RequestBody UpdateAttributeRequest req) {
        access.requireAdmin();
        return ResponseEntity.ok()
                .header("Cache-Control", "private, no-store")
                .body(service.updateAttribute(attrId, req));
    }

    @DeleteMapping("/attributes/{attrId}")
    public ResponseEntity<Void> deleteAttribute(@PathVariable UUID attrId) {
        access.requireAdmin();
        service.deleteAttribute(attrId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/attributes/{attrId}/options")
    public ResponseEntity<CategoryQueryService.AttributeOption> addOption(
            @PathVariable UUID attrId, @RequestBody AddOptionRequest req) {
        access.requireAdmin();
        CategoryQueryService.AttributeOption created = service.addOption(attrId, req);
        return ResponseEntity.created(URI.create("/api/v1/admin/categories/attributes/options/" + created.id()))
                .header("Cache-Control", "private, no-store")
                .body(created);
    }

    @DeleteMapping("/attributes/options/{optId}")
    public ResponseEntity<Void> deleteOption(@PathVariable UUID optId) {
        access.requireAdmin();
        service.deleteOption(optId);
        return ResponseEntity.noContent().build();
    }
}
