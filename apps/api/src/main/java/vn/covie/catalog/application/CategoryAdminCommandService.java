package vn.covie.catalog.application;

import java.text.Normalizer;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.catalog.model.*;
import vn.covie.catalog.persistence.*;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@Service
public class CategoryAdminCommandService {
    private final CategoryRepository categories;
    private final CategoryAttributeRepository attributes;
    private final CategoryAttributeOptionRepository options;
    private final CatalogItemRepository catalogItems;

    public CategoryAdminCommandService(CategoryRepository categories, CategoryAttributeRepository attributes,
            CategoryAttributeOptionRepository options, CatalogItemRepository catalogItems) {
        this.categories = categories;
        this.attributes = attributes;
        this.options = options;
        this.catalogItems = catalogItems;
    }

    @Transactional(readOnly = true)
    public List<AdminCategorySummary> listAll() {
        List<CategoryEntity> all = categories.findAllByDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc();
        Map<UUID, Long> attrCounts = attributes.findAll().stream()
                .collect(Collectors.groupingBy(CategoryAttributeEntity::getCategoryId, Collectors.counting()));
        return all.stream()
                .map(c -> AdminCategorySummary.from(c, attrCounts.getOrDefault(c.getId(), 0L).intValue()))
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminCategoryDetail getDetail(UUID id) {
        CategoryEntity category = categories.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Danh mục không tồn tại."));
        List<CategoryAttributeEntity> defs = attributes.findAllByCategoryIdOrderBySortOrderAscNameAscIdAsc(id);
        Map<UUID, List<CategoryAttributeOptionEntity>> optionsByAttr = defs.isEmpty() ? Map.of()
                : options.findAllByCategoryAttributeIdInOrderBySortOrderAscOptionValueAscIdAsc(
                        defs.stream().map(CategoryAttributeEntity::getId).toList())
                        .stream().collect(Collectors.groupingBy(CategoryAttributeOptionEntity::getCategoryAttributeId));
        List<CategoryEntity> children = categories.findAllByDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc().stream()
                .filter(c -> id.equals(c.getParentId()))
                .toList();
        return AdminCategoryDetail.from(category, defs, optionsByAttr, children);
    }

    @Transactional
    public AdminCategorySummary createCategory(CreateCategoryRequest req) {
        if (req.name() == null || req.name().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tên danh mục không được để trống.");
        }
        UUID parentId = req.parentId();
        if (parentId != null) {
            categories.findByIdAndDeletedAtIsNull(parentId)
                    .orElseThrow(() -> new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Danh mục cha không tồn tại."));
        }
        String slug = req.slug() != null && !req.slug().isBlank() ? normalizeSlug(req.slug()) : normalizeSlug(req.name());
        boolean exists = parentId == null
                ? categories.existsByParentIdIsNullAndSlugAndDeletedAtIsNull(slug)
                : categories.existsByParentIdAndSlugAndDeletedAtIsNull(parentId, slug);
        if (exists) {
            slug = slug + "-" + UUID.randomUUID().toString().substring(0, 6);
        }
        CategoryCatalogType catalogType = req.catalogType() != null ? req.catalogType() : CategoryCatalogType.PRODUCT;
        CategoryEntity entity = CategoryEntity.create(UUID.randomUUID(), parentId, req.name().trim(), slug, catalogType,
                CategoryStatus.ACTIVE, req.sortOrder());
        categories.save(entity);
        return AdminCategorySummary.from(entity, 0);
    }

    @Transactional
    public AdminCategorySummary updateCategory(UUID id, UpdateCategoryRequest req) {
        CategoryEntity category = categories.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Danh mục không tồn tại."));
        if (req.name() == null || req.name().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tên danh mục không được để trống.");
        }
        UUID parentId = req.parentId();
        if (parentId != null) {
            if (parentId.equals(id)) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Danh mục không thể làm cha của chính mình.");
            }
            categories.findByIdAndDeletedAtIsNull(parentId)
                    .orElseThrow(() -> new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Danh mục cha không tồn tại."));
        }
        String slug = req.slug() != null && !req.slug().isBlank() ? normalizeSlug(req.slug()) : category.getSlug();
        CategoryCatalogType catalogType = req.catalogType() != null ? req.catalogType() : category.getCatalogType();
        CategoryStatus status = req.status() != null ? req.status() : category.getStatus();
        category.update(req.name().trim(), slug, catalogType, parentId, status, req.sortOrder());
        categories.save(category);
        long attrCount = attributes.findAllByCategoryIdOrderBySortOrderAscNameAscIdAsc(id).size();
        return AdminCategorySummary.from(category, (int) attrCount);
    }

    @Transactional
    public void deleteCategory(UUID id) {
        CategoryEntity category = categories.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Danh mục không tồn tại."));
        if (categories.existsByParentIdAndDeletedAtIsNull(id)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Không thể xóa danh mục đang có danh mục con.");
        }
        if (catalogItems.existsByPrimaryCategoryIdAndDeletedAtIsNull(id)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Không thể xóa danh mục đang có sản phẩm hoặc dịch vụ liên kết.");
        }
        category.softDelete(Instant.now());
        categories.save(category);
    }

    @Transactional
    public CategoryQueryService.AttributeDefinition createAttribute(UUID categoryId, CreateAttributeRequest req) {
        categories.findByIdAndDeletedAtIsNull(categoryId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Danh mục không tồn tại."));
        if (req.name() == null || req.name().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tên thuộc tính không được để trống.");
        }
        String key = req.attributeKey() != null && !req.attributeKey().isBlank()
                ? normalizeKey(req.attributeKey())
                : normalizeKey(req.name());
        if (attributes.existsByCategoryIdAndAttributeKey(categoryId, key)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Mã thuộc tính '" + key + "' đã tồn tại trong danh mục này.");
        }
        CategoryAttributeType type = req.dataType() != null ? req.dataType() : CategoryAttributeType.TEXT;
        UUID attrId = UUID.randomUUID();
        CategoryAttributeEntity attr = CategoryAttributeEntity.create(attrId, categoryId, req.name().trim(), key, type,
                req.isRequired(), req.isFilterable(), req.sortOrder());
        attributes.save(attr);

        List<CategoryAttributeOptionEntity> optList = new ArrayList<>();
        if (req.options() != null && !req.options().isEmpty()) {
            int sort = 1;
            for (String optVal : req.options()) {
                if (optVal != null && !optVal.isBlank()) {
                    var opt = CategoryAttributeOptionEntity.create(UUID.randomUUID(), attrId, optVal.trim(), sort++);
                    optList.add(options.save(opt));
                }
            }
        }
        return CategoryQueryService.AttributeDefinition.from(attr, optList);
    }

    @Transactional
    public CategoryQueryService.AttributeDefinition updateAttribute(UUID attrId, UpdateAttributeRequest req) {
        CategoryAttributeEntity attr = attributes.findById(attrId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Thuộc tính không tồn tại."));
        if (req.name() == null || req.name().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Tên thuộc tính không được để trống.");
        }
        String key = req.attributeKey() != null && !req.attributeKey().isBlank()
                ? normalizeKey(req.attributeKey())
                : attr.getAttributeKey();
        if (!key.equals(attr.getAttributeKey()) && attributes.existsByCategoryIdAndAttributeKey(attr.getCategoryId(), key)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Mã thuộc tính '" + key + "' đã tồn tại trong danh mục này.");
        }
        CategoryAttributeType type = req.dataType() != null ? req.dataType() : attr.getDataType();
        attr.update(req.name().trim(), key, type, req.isRequired(), req.isFilterable(), req.sortOrder());
        attributes.save(attr);
        List<CategoryAttributeOptionEntity> optList = options.findAllByCategoryAttributeIdOrderBySortOrderAscOptionValueAscIdAsc(attrId);
        return CategoryQueryService.AttributeDefinition.from(attr, optList);
    }

    @Transactional
    public void deleteAttribute(UUID attrId) {
        CategoryAttributeEntity attr = attributes.findById(attrId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Thuộc tính không tồn tại."));
        options.deleteAllByCategoryAttributeId(attrId);
        attributes.delete(attr);
    }

    @Transactional
    public CategoryQueryService.AttributeOption addOption(UUID attrId, AddOptionRequest req) {
        attributes.findById(attrId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Thuộc tính không tồn tại."));
        if (req.optionValue() == null || req.optionValue().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Giá trị tùy chọn không được để trống.");
        }
        String val = req.optionValue().trim();
        if (options.existsByCategoryAttributeIdAndOptionValue(attrId, val)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.CONFLICT, "Giá trị tùy chọn '" + val + "' đã tồn tại.");
        }
        CategoryAttributeOptionEntity opt = CategoryAttributeOptionEntity.create(UUID.randomUUID(), attrId, val, req.sortOrder());
        options.save(opt);
        return CategoryQueryService.AttributeOption.from(opt);
    }

    @Transactional
    public void deleteOption(UUID optId) {
        CategoryAttributeOptionEntity opt = options.findById(optId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Tùy chọn không tồn tại."));
        options.delete(opt);
    }

    private static String normalizeSlug(String input) {
        String decomposed = Normalizer.normalize(input == null ? "" : input, Normalizer.Form.NFD)
                .replace("đ", "d").replace("Đ", "D")
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return decomposed.isEmpty() ? "category" : decomposed;
    }

    private static String normalizeKey(String input) {
        String decomposed = Normalizer.normalize(input == null ? "" : input, Normalizer.Form.NFD)
                .replace("đ", "d").replace("Đ", "D")
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
        return decomposed.isEmpty() ? "attr_key" : decomposed;
    }

    public record AdminCategorySummary(UUID id, UUID parentId, String name, String slug,
            CategoryCatalogType catalogType, CategoryStatus status, int sortOrder, int attributeCount) {
        static AdminCategorySummary from(CategoryEntity c, int attrCount) {
            return new AdminCategorySummary(c.getId(), c.getParentId(), c.getName(), c.getSlug(),
                    c.getCatalogType(), c.getStatus(), c.getSortOrder(), attrCount);
        }
    }

    public record AdminCategoryDetail(UUID id, UUID parentId, String name, String slug,
            CategoryCatalogType catalogType, CategoryStatus status, int sortOrder,
            List<CategoryQueryService.AttributeDefinition> attributes,
            List<AdminCategorySummary> children) {
        static AdminCategoryDetail from(CategoryEntity c, List<CategoryAttributeEntity> defs,
                Map<UUID, List<CategoryAttributeOptionEntity>> optionsByAttr, List<CategoryEntity> children) {
            return new AdminCategoryDetail(c.getId(), c.getParentId(), c.getName(), c.getSlug(),
                    c.getCatalogType(), c.getStatus(), c.getSortOrder(),
                    defs.stream().map(a -> CategoryQueryService.AttributeDefinition.from(a, optionsByAttr.getOrDefault(a.getId(), List.of()))).toList(),
                    children.stream().map(ch -> AdminCategorySummary.from(ch, 0)).toList());
        }
    }

    public record CreateCategoryRequest(String name, String slug, CategoryCatalogType catalogType, UUID parentId, int sortOrder) {}
    public record UpdateCategoryRequest(String name, String slug, CategoryCatalogType catalogType, UUID parentId, CategoryStatus status, int sortOrder) {}
    public record CreateAttributeRequest(String name, String attributeKey, CategoryAttributeType dataType, boolean isRequired, boolean isFilterable, int sortOrder, List<String> options) {}
    public record UpdateAttributeRequest(String name, String attributeKey, CategoryAttributeType dataType, boolean isRequired, boolean isFilterable, int sortOrder) {}
    public record AddOptionRequest(String optionValue, int sortOrder) {}
}
