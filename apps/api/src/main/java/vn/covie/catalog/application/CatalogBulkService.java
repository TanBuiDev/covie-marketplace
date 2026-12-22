package vn.covie.catalog.application;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import vn.covie.catalog.api.dto.CatalogItemManagementResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkEditItemResult;
import vn.covie.catalog.api.dto.bulk.CatalogBulkEditRequest;
import vn.covie.catalog.api.dto.bulk.CatalogBulkEditResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkImportConfirmResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkImportPreviewResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkImportRowResult;
import vn.covie.catalog.api.dto.create.CreateCatalogItemRequest;
import vn.covie.catalog.api.dto.create.LocationOfferCreateRequest;
import vn.covie.catalog.model.CatalogItemEntity;
import vn.covie.catalog.model.CatalogItemType;
import vn.covie.catalog.model.CategoryEntity;
import vn.covie.catalog.model.CategoryStatus;
import vn.covie.catalog.model.InventoryMode;
import vn.covie.catalog.model.ListingKind;
import vn.covie.catalog.persistence.CatalogItemRepository;
import vn.covie.catalog.persistence.CategoryRepository;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantLocationStatus;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.merchants.security.MerchantCapability;
import vn.covie.shared.concurrency.VersionPrecondition;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/**
 * Handles seller CSV bulk catalog import (dry-run preview + row-isolated atomic commit)
 * and bounded bulk edits (&le; 100 items) while preserving moderation, lifecycle, and access rules.
 */
@Service
public class CatalogBulkService {

    public static final int MAX_CSV_BYTES = 1_048_576; // 1 MiB
    public static final int MAX_IMPORT_ROWS = 500;
    public static final int MAX_BULK_EDIT_IDS = 100;
    private static final List<String> EXPECTED_HEADERS = List.of(
            "name",
            "type",
            "listing_kind",
            "category_slug",
            "description",
            "location_id",
            "price_vnd",
            "inventory_mode"
    );
    private static final Set<String> ALLOWED_ACTIONS = Set.of("ACTIVATE", "PAUSE", "ARCHIVE");

    private final MerchantAccessPolicy access;
    private final CategoryRepository categories;
    private final MerchantLocationRepository locations;
    private final CatalogItemRepository items;
    private final CatalogAggregateValidator validator;
    private final CatalogCreateService creator;
    private final CatalogLifecycleService lifecycle;
    private final CatalogSearchDocumentService search;
    private final AppClock clock;
    private final TransactionTemplate readOnlyTx;
    private final TransactionTemplate requiresNewTx;

    public CatalogBulkService(
            MerchantAccessPolicy access,
            CategoryRepository categories,
            MerchantLocationRepository locations,
            CatalogItemRepository items,
            CatalogAggregateValidator validator,
            CatalogCreateService creator,
            CatalogLifecycleService lifecycle,
            CatalogSearchDocumentService search,
            AppClock clock,
            PlatformTransactionManager txManager
    ) {
        this.access = access;
        this.categories = categories;
        this.locations = locations;
        this.items = items;
        this.validator = validator;
        this.creator = creator;
        this.lifecycle = lifecycle;
        this.search = search;
        this.clock = clock;

        TransactionTemplate ro = new TransactionTemplate(txManager);
        ro.setReadOnly(true);
        this.readOnlyTx = ro;

        TransactionTemplate rn = new TransactionTemplate(txManager);
        rn.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.requiresNewTx = rn;
    }

    public String buildTemplateCsv(UUID merchantId) {
        access.require(merchantId, MerchantCapability.MANAGE_CATALOG_STRUCTURE);
        String sampleLocationId = readOnlyTx.execute(status -> locations
                .findAllByMerchantProfileIdAndLocationStatusAndDeletedAtIsNull(
                        merchantId,
                        MerchantLocationStatus.ACTIVE
                ).stream()
                .findFirst()
                .map(loc -> loc.getId().toString())
                .orElse("00000000-0000-0000-0000-000000000000"));
        String sampleCategorySlug = readOnlyTx.execute(status -> categories
                .findAllByDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc().stream()
                .filter(c -> c.getStatus() == CategoryStatus.ACTIVE)
                .filter(c -> c.getCatalogType().supports(CatalogItemType.PRODUCT))
                .findFirst()
                .map(CategoryEntity::getSlug)
                .orElse("rau-cu-trai-cay"));

        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append(String.join(",", EXPECTED_HEADERS)).append('\n');
        sb.append("Rau cai huu co 500g,PRODUCT,STANDARD,")
                .append(sampleCategorySlug)
                .append(",Thu hoach moi sang,")
                .append(sampleLocationId)
                .append(",35000,TRACKED\n");
        return sb.toString();
    }

    public CatalogBulkImportPreviewResponse previewImport(UUID merchantId, String csvContent) {
        access.require(merchantId, MerchantCapability.MANAGE_CATALOG_STRUCTURE);
        List<PreparedRow> prepared = readOnlyTx.execute(status -> prepareRows(merchantId, csvContent));
        List<CatalogBulkImportRowResult> rows = prepared.stream()
                .map(p -> new CatalogBulkImportRowResult(p.rowNumber(), p.error() == null, p.name(), p.error(), null))
                .toList();
        int validCount = (int) rows.stream().filter(CatalogBulkImportRowResult::valid).count();
        return new CatalogBulkImportPreviewResponse(rows.size(), validCount, rows.size() - validCount, rows);
    }

    public CatalogBulkImportConfirmResponse confirmImport(UUID merchantId, String csvContent) {
        access.require(merchantId, MerchantCapability.MANAGE_CATALOG_STRUCTURE);
        List<PreparedRow> prepared = readOnlyTx.execute(status -> prepareRows(merchantId, csvContent));
        String batchKey = UUID.randomUUID().toString().replace("-", "").substring(0, 12);

        List<CatalogBulkImportRowResult> results = new ArrayList<>(prepared.size());
        int createdCount = 0;
        for (PreparedRow row : prepared) {
            if (row.error() != null || row.request() == null) {
                results.add(new CatalogBulkImportRowResult(row.rowNumber(), false, row.name(), row.error(), null));
                continue;
            }
            try {
                CatalogItemManagementResponse created = requiresNewTx.execute(status ->
                        creator.create(merchantId, "bulk-" + batchKey + "-r" + row.rowNumber(), row.request()).response());
                UUID createdId = created == null ? null : created.id();
                createdCount++;
                results.add(new CatalogBulkImportRowResult(row.rowNumber(), true, row.name(), null, createdId));
            } catch (RuntimeException ex) {
                results.add(new CatalogBulkImportRowResult(
                        row.rowNumber(),
                        false,
                        row.name(),
                        ex.getMessage() == null ? "Không thể tạo mặt hàng cho dòng này." : ex.getMessage(),
                        null
                ));
            }
        }
        return new CatalogBulkImportConfirmResponse(
                results.size(),
                createdCount,
                results.size() - createdCount,
                results
        );
    }

    public CatalogBulkEditResponse bulkEdit(UUID merchantId, CatalogBulkEditRequest request) {
        if (request == null || request.itemIds() == null || request.itemIds().isEmpty()) {
            throw validation("itemIds must contain at least 1 item.");
        }
        if (request.itemIds().size() > MAX_BULK_EDIT_IDS) {
            throw validation("itemIds must not exceed " + MAX_BULK_EDIT_IDS + " items.");
        }
        String normalizedAction = request.action() == null || request.action().isBlank()
                ? null
                : request.action().trim().toUpperCase(Locale.ROOT);
        if (normalizedAction != null && !ALLOWED_ACTIONS.contains(normalizedAction)) {
            throw validation("Unsupported bulk edit action: " + normalizedAction);
        }
        if (normalizedAction == null && request.categoryId() == null) {
            throw validation("Provide at least one operation (action or categoryId).");
        }

        if (normalizedAction != null) {
            access.require(merchantId, MerchantCapability.PUBLISH_CATALOG);
        }
        if (request.categoryId() != null) {
            access.require(merchantId, MerchantCapability.MANAGE_CATALOG_STRUCTURE);
        }

        List<UUID> uniqueIds = new ArrayList<>(new LinkedHashSet<>(request.itemIds()));

        // Verify ownership and target category upfront inside read-only transaction (fail closed).
        CategoryEntity targetCategory = readOnlyTx.execute(status -> {
            CategoryEntity cat = null;
            if (request.categoryId() != null) {
                cat = categories.findByIdAndStatusAndDeletedAtIsNull(request.categoryId(), CategoryStatus.ACTIVE)
                        .orElseThrow(() -> notFound("Category was not found."));
            }
            for (UUID itemId : uniqueIds) {
                items.findByIdAndMerchantProfileIdAndDeletedAtIsNull(itemId, merchantId)
                        .orElseThrow(() -> notFound("Catalog item was not found."));
            }
            return cat;
        });

        List<CatalogBulkEditItemResult> itemResults = new ArrayList<>(uniqueIds.size());
        int succeeded = 0;
        for (UUID itemId : uniqueIds) {
            try {
                Long newVersion = requiresNewTx.execute(status -> applySingleEdit(
                        merchantId,
                        itemId,
                        normalizedAction,
                        targetCategory
                ));
                succeeded++;
                itemResults.add(new CatalogBulkEditItemResult(itemId, true, null, newVersion));
            } catch (RuntimeException ex) {
                itemResults.add(new CatalogBulkEditItemResult(
                        itemId,
                        false,
                        ex.getMessage() == null ? "Không thể cập nhật mặt hàng." : ex.getMessage(),
                        null
                ));
            }
        }
        return new CatalogBulkEditResponse(
                uniqueIds.size(),
                succeeded,
                uniqueIds.size() - succeeded,
                itemResults
        );
    }

    private Long applySingleEdit(
            UUID merchantId,
            UUID itemId,
            String action,
            CategoryEntity targetCategory
    ) {
        CatalogItemEntity item = items.findLockedByIdAndMerchantProfileIdAndDeletedAtIsNull(itemId, merchantId)
                .orElseThrow(() -> notFound("Catalog item was not found."));

        if (targetCategory != null) {
            if (!targetCategory.getCatalogType().supports(item.getItemType())) {
                throw new ApiException(
                        ErrorCode.CATEGORY_NOT_COMPATIBLE,
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        "Category does not support item type " + item.getItemType()
                );
            }
            validator.validate(targetCategory.getId(), item.getItemType(), List.of());
            item.update(targetCategory.getId(), item.getName(), item.getDescription(), clock.now());
            item = items.saveAndFlush(item);
            search.rebuild(item.getId());
        }

        if (action == null) {
            return item.getVersion();
        }

        String ifMatch = VersionPrecondition.format(item.getVersion());
        return switch (action) {
            case "PAUSE" -> lifecycle.pause(merchantId, itemId, ifMatch).version();
            case "ACTIVATE" -> (item.getListingStatus() == vn.covie.catalog.model.ListingStatus.DRAFT
                    ? lifecycle.publish(merchantId, itemId, ifMatch)
                    : lifecycle.activate(merchantId, itemId, ifMatch)).version();
            case "ARCHIVE" -> lifecycle.archive(merchantId, itemId, ifMatch).version();
            default -> throw validation("Unsupported action.");
        };
    }

    private List<PreparedRow> prepareRows(UUID merchantId, String csvContent) {
        if (csvContent == null || csvContent.isBlank()) {
            throw validation("CSV content must not be empty.");
        }
        byte[] utf8 = csvContent.getBytes(StandardCharsets.UTF_8);
        if (utf8.length > MAX_CSV_BYTES) {
            throw validation("CSV file exceeds maximum size of 1 MiB.");
        }
        String clean = csvContent.startsWith("\uFEFF") ? csvContent.substring(1) : csvContent;
        List<List<String>> parsedLines = parseCsvRecords(clean);
        if (parsedLines.isEmpty()) {
            throw validation("CSV must include a header row.");
        }

        List<String> header = parsedLines.getFirst().stream()
                .map(s -> s.trim().toLowerCase(Locale.ROOT))
                .toList();
        if (!EXPECTED_HEADERS.equals(header)) {
            throw validation("CSV header must match: " + String.join(",", EXPECTED_HEADERS));
        }

        List<List<String>> dataRows = new ArrayList<>();
        for (int i = 1; i < parsedLines.size(); i++) {
            List<String> row = parsedLines.get(i);
            boolean allBlank = row.stream().allMatch(cell -> cell == null || cell.isBlank());
            if (!allBlank) {
                dataRows.add(row);
            }
        }
        if (dataRows.isEmpty()) {
            throw validation("CSV contains no data rows.");
        }
        if (dataRows.size() > MAX_IMPORT_ROWS) {
            throw validation("CSV must not exceed " + MAX_IMPORT_ROWS + " data rows.");
        }

        Map<String, CategoryEntity> activeCategoriesBySlug = new HashMap<>();
        for (CategoryEntity c : categories.findAllByDeletedAtIsNullOrderBySortOrderAscNameAscIdAsc()) {
            if (c.getStatus() == CategoryStatus.ACTIVE && c.getSlug() != null) {
                activeCategoriesBySlug.putIfAbsent(c.getSlug().toLowerCase(Locale.ROOT), c);
            }
        }

        Map<UUID, MerchantLocationEntity> activeLocationsById = new HashMap<>();
        for (MerchantLocationEntity loc : locations
                .findAllByMerchantProfileIdAndLocationStatusAndDeletedAtIsNull(
                        merchantId,
                        MerchantLocationStatus.ACTIVE
                )) {
            activeLocationsById.put(loc.getId(), loc);
        }

        List<PreparedRow> out = new ArrayList<>(dataRows.size());
        for (int i = 0; i < dataRows.size(); i++) {
            out.add(validateSingleRow(i + 1, dataRows.get(i), activeCategoriesBySlug, activeLocationsById));
        }
        return out;
    }

    private PreparedRow validateSingleRow(
            int rowNumber,
            List<String> rawCells,
            Map<String, CategoryEntity> activeCategoriesBySlug,
            Map<UUID, MerchantLocationEntity> activeLocationsById
    ) {
        String candidateName = !rawCells.isEmpty() ? rawCells.get(0).trim() : "";
        if (rawCells.size() != EXPECTED_HEADERS.size()) {
            return PreparedRow.invalid(
                    rowNumber,
                    candidateName,
                    "Dòng phải có đúng " + EXPECTED_HEADERS.size() + " cột."
            );
        }
        for (String cell : rawCells) {
            if (hasFormulaPrefix(cell)) {
                return PreparedRow.invalid(
                        rowNumber,
                        candidateName,
                        "Ô dữ liệu bắt đầu bằng ký tự công thức bị chặn (=, +, -, @, tab, cr)."
                );
            }
        }

        String name = rawCells.get(0).trim();
        String typeRaw = rawCells.get(1).trim().toUpperCase(Locale.ROOT);
        String kindRaw = rawCells.get(2).trim().toUpperCase(Locale.ROOT);
        String categorySlug = rawCells.get(3).trim().toLowerCase(Locale.ROOT);
        String description = rawCells.get(4).trim();
        String locationIdRaw = rawCells.get(5).trim();
        String priceRaw = rawCells.get(6).trim();
        String invModeRaw = rawCells.get(7).trim().toUpperCase(Locale.ROOT);

        if (name.isBlank() || name.length() > 220) {
            return PreparedRow.invalid(rowNumber, name, "Tên mặt hàng không hợp lệ (1–220 ký tự).");
        }
        CatalogItemType itemType;
        try {
            itemType = CatalogItemType.valueOf(typeRaw);
        } catch (IllegalArgumentException ex) {
            return PreparedRow.invalid(rowNumber, name, "type phải là PRODUCT hoặc SERVICE.");
        }
        ListingKind listingKind;
        try {
            listingKind = ListingKind.valueOf(kindRaw);
        } catch (IllegalArgumentException ex) {
            return PreparedRow.invalid(rowNumber, name, "listing_kind phải là STANDARD hoặc RESALE.");
        }
        if (itemType == CatalogItemType.SERVICE && listingKind == ListingKind.RESALE) {
            return PreparedRow.invalid(rowNumber, name, "Dịch vụ không hỗ trợ phân loại RESALE.");
        }

        CategoryEntity category = activeCategoriesBySlug.get(categorySlug);
        if (category == null) {
            return PreparedRow.invalid(rowNumber, name, "Không tìm thấy danh mục đang hoạt động: " + categorySlug);
        }
        if (!category.getCatalogType().supports(itemType)) {
            return PreparedRow.invalid(rowNumber, name, "Danh mục không tương thích loại " + itemType);
        }
        try {
            validator.validate(category.getId(), itemType, List.of());
        } catch (ApiException ex) {
            return PreparedRow.invalid(rowNumber, name, ex.getMessage());
        }

        if (description.length() > 10_000) {
            return PreparedRow.invalid(rowNumber, name, "Mô tả vượt quá 10.000 ký tự.");
        }

        UUID locationId;
        try {
            locationId = UUID.fromString(locationIdRaw);
        } catch (IllegalArgumentException ex) {
            return PreparedRow.invalid(rowNumber, name, "location_id không phải UUID hợp lệ.");
        }
        MerchantLocationEntity location = activeLocationsById.get(locationId);
        if (location == null) {
            return PreparedRow.invalid(rowNumber, name, "Chi nhánh không tồn tại hoặc không thuộc cửa hàng đang hoạt động.");
        }
        if (itemType == CatalogItemType.SERVICE && !location.isServiceEnabled()) {
            return PreparedRow.invalid(rowNumber, name, "Chi nhánh chưa bật bán dịch vụ.");
        }

        long priceVnd;
        try {
            priceVnd = Long.parseLong(priceRaw);
        } catch (NumberFormatException ex) {
            return PreparedRow.invalid(rowNumber, name, "price_vnd phải là số nguyên dương.");
        }
        if (priceVnd <= 0) {
            return PreparedRow.invalid(rowNumber, name, "price_vnd phải lớn hơn 0.");
        }

        InventoryMode inventoryMode = null;
        if (itemType == CatalogItemType.PRODUCT) {
            try {
                inventoryMode = InventoryMode.valueOf(invModeRaw);
            } catch (IllegalArgumentException ex) {
                return PreparedRow.invalid(rowNumber, name, "inventory_mode cho PRODUCT phải là TRACKED hoặc UNTRACKED.");
            }
        } else if (!invModeRaw.isBlank()) {
            return PreparedRow.invalid(rowNumber, name, "SERVICE không sử dụng inventory_mode.");
        }

        CreateCatalogItemRequest req = new CreateCatalogItemRequest(
                itemType,
                listingKind,
                category.getId(),
                name,
                description.isEmpty() ? null : description,
                List.of(),
                List.of(),
                List.of(),
                List.of(),
                List.of(),
                List.of(new LocationOfferCreateRequest(
                        locationId,
                        CatalogCreateService.DEFAULT_VARIANT_KEY,
                        priceVnd,
                        "VND",
                        true,
                        inventoryMode,
                        null
                )),
                null
        );
        return new PreparedRow(rowNumber, name, null, req);
    }

    static boolean hasFormulaPrefix(String raw) {
        if (raw == null || raw.isEmpty()) return false;
        char firstRaw = raw.charAt(0);
        if (isFormulaChar(firstRaw)) return true;
        String trimmed = raw.trim();
        return !trimmed.isEmpty() && isFormulaChar(trimmed.charAt(0));
    }

    private static boolean isFormulaChar(char ch) {
        return ch == '=' || ch == '+' || ch == '-' || ch == '@' || ch == '\t' || ch == '\r';
    }

    private static List<List<String>> parseCsvRecords(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> currentRow = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean inQuotes = false;

        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (inQuotes) {
                if (ch == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
                        field.append('"');
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    field.append(ch);
                }
            } else {
                if (ch == '"') {
                    inQuotes = true;
                } else if (ch == ',') {
                    currentRow.add(field.toString());
                    field.setLength(0);
                } else if (ch == '\r') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '\n') {
                        i++;
                    }
                    currentRow.add(field.toString());
                    rows.add(currentRow);
                    currentRow = new ArrayList<>();
                    field.setLength(0);
                } else if (ch == '\n') {
                    currentRow.add(field.toString());
                    rows.add(currentRow);
                    currentRow = new ArrayList<>();
                    field.setLength(0);
                } else {
                    field.append(ch);
                }
            }
        }
        if (inQuotes) {
            throw validation("Malformed CSV: unclosed quote.");
        }
        if (field.length() > 0 || !currentRow.isEmpty()) {
            currentRow.add(field.toString());
            rows.add(currentRow);
        }
        return rows;
    }

    private static ApiException validation(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }

    private static ApiException notFound(String message) {
        return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, message);
    }

    private record PreparedRow(int rowNumber, String name, String error, CreateCatalogItemRequest request) {
        static PreparedRow invalid(int rowNumber, String name, String error) {
            return new PreparedRow(rowNumber, name, error, null);
        }
    }
}
