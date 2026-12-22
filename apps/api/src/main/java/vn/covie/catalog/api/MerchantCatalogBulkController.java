package vn.covie.catalog.api;

import jakarta.validation.Valid;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.covie.catalog.api.dto.bulk.CatalogBulkEditRequest;
import vn.covie.catalog.api.dto.bulk.CatalogBulkEditResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkImportConfirmResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkImportPreviewResponse;
import vn.covie.catalog.api.dto.bulk.CatalogBulkImportRequest;
import vn.covie.catalog.application.CatalogBulkService;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

@RestController
@RequestMapping("/api/v1/merchants/{merchantId}/catalog-items")
public class MerchantCatalogBulkController {

    private final CatalogBulkService bulk;

    public MerchantCatalogBulkController(CatalogBulkService bulk) {
        this.bulk = bulk;
    }

    @GetMapping(value = "/import/template", produces = "text/csv; charset=UTF-8")
    public ResponseEntity<byte[]> downloadTemplate(@PathVariable UUID merchantId) {
        String csv = bulk.buildTemplateCsv(merchantId);
        HttpHeaders headers = new HttpHeaders();
        headers.set(HttpHeaders.CACHE_CONTROL, "private, no-store");
        headers.setContentType(new MediaType("text", "csv", StandardCharsets.UTF_8));
        headers.setContentDisposition(
                ContentDisposition.attachment().filename("covie-catalog-import-template.csv").build()
        );
        return ResponseEntity.ok().headers(headers).body(csv.getBytes(StandardCharsets.UTF_8));
    }

    @PostMapping(value = "/import/preview", consumes = MediaType.APPLICATION_JSON_VALUE)
    public CatalogBulkImportPreviewResponse previewJson(
            @PathVariable UUID merchantId,
            @Valid @RequestBody CatalogBulkImportRequest request
    ) {
        return bulk.previewImport(merchantId, request.csvContent());
    }

    @PostMapping(value = "/import/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CatalogBulkImportPreviewResponse previewMultipart(
            @PathVariable UUID merchantId,
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        return bulk.previewImport(merchantId, readCsvBytes(file));
    }

    @PostMapping(value = "/import/confirm", consumes = MediaType.APPLICATION_JSON_VALUE)
    public CatalogBulkImportConfirmResponse confirmJson(
            @PathVariable UUID merchantId,
            @Valid @RequestBody CatalogBulkImportRequest request
    ) {
        return bulk.confirmImport(merchantId, request.csvContent());
    }

    @PostMapping(value = "/import/confirm", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public CatalogBulkImportConfirmResponse confirmMultipart(
            @PathVariable UUID merchantId,
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        return bulk.confirmImport(merchantId, readCsvBytes(file));
    }

    @PostMapping("/bulk-edit")
    public CatalogBulkEditResponse bulkEdit(
            @PathVariable UUID merchantId,
            @Valid @RequestBody CatalogBulkEditRequest request
    ) {
        return bulk.bulkEdit(merchantId, request);
    }

    private static String readCsvBytes(MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "CSV file must not be empty.");
        }
        if (file.getSize() > CatalogBulkService.MAX_CSV_BYTES) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "CSV file exceeds maximum size of 1 MiB.");
        }
        return new String(file.getBytes(), StandardCharsets.UTF_8);
    }
}
