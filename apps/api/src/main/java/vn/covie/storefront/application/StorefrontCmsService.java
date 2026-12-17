package vn.covie.storefront.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.admin.security.AdminAccessPolicy;
import vn.covie.audit.AuditLogWriter;
import vn.covie.shared.concurrency.VersionPrecondition;
import vn.covie.shared.time.AppClock;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;
import vn.covie.shared.web.RequestIdAccessor;

/**
 * Live Storefront CMS Blocks & SEO configuration backed by PostgreSQL with
 * strict If-Match ETag optimistic concurrency (VersionPrecondition) and audit logs.
 */
@Service
public class StorefrontCmsService {
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final UUID SEO_AUDIT_ENTITY_ID = UUID.fromString("01950000-0000-7000-8000-000000000900");

    private final JdbcTemplate jdbc;
    private final AdminAccessPolicy adminAccess;
    private final AuditLogWriter audit;
    private final AppClock clock;
    private final RequestIdAccessor requestIds;

    public StorefrontCmsService(
            JdbcTemplate jdbc,
            AdminAccessPolicy adminAccess,
            AuditLogWriter audit,
            AppClock clock,
            RequestIdAccessor requestIds) {
        this.jdbc = jdbc;
        this.adminAccess = adminAccess;
        this.audit = audit;
        this.clock = clock;
        this.requestIds = requestIds;
    }

    @Transactional(readOnly = true)
    public PublicStorefrontCmsResponse publicSnapshot() {
        List<CmsBlockResponse> blocks = listBlocksInternal(true);
        SeoConfigResponse seo = loadSeoInternal();
        return new PublicStorefrontCmsResponse(blocks, seo);
    }

    @Transactional(readOnly = true)
    public AdminStorefrontCmsResponse adminSnapshot() {
        adminAccess.requireAnyAdminGroup();
        return new AdminStorefrontCmsResponse(listBlocksInternal(false), loadSeoInternal());
    }

    @Transactional
    public CmsBlockResponse updateBlock(String slotKeyRaw, String ifMatch, UpdateCmsBlockRequest request) {
        var actor = adminAccess.requireAdmin();
        String slotKey = requireSlotKey(slotKeyRaw);
        long expectedVersion = VersionPrecondition.parseRequired(ifMatch);

        CmsBlockResponse current = loadBlockOrThrow(slotKey);
        VersionPrecondition.require(expectedVersion, current.version());

        String title = requireText(request == null ? null : request.title(), 2, 180, "title");
        String subtitle = trimOrNull(request == null ? null : request.subtitle(), 1000);
        String ctaLabel = trimOrNull(request == null ? null : request.ctaLabel(), 80);
        String ctaHref = trimOrNull(request == null ? null : request.ctaHref(), 240);
        boolean enabled = request != null && request.enabled() != null ? request.enabled() : current.enabled();
        String configJson = serializeConfig(request == null ? null : request.configJson(), current.configJson());
        Instant now = clock.now();

        int updated = jdbc.update(
                """
                update storefront_cms_blocks
                set title = ?, subtitle = ?, cta_label = ?, cta_href = ?, enabled = ?,
                    config_json = cast(? as jsonb), version = version + 1,
                    updated_by_user_id = ?, updated_at = ?
                where slot_key = ? and version = ?
                """,
                title, subtitle, ctaLabel, ctaHref, enabled,
                configJson, actor.userId(), Timestamp.from(now),
                slotKey, expectedVersion);
        if (updated != 1) {
            CmsBlockResponse latest = loadBlockOrThrow(slotKey);
            VersionPrecondition.require(expectedVersion, latest.version());
        }

        CmsBlockResponse saved = loadBlockOrThrow(slotKey);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("slotKey", slotKey);
        meta.put("enabled", saved.enabled());
        meta.put("previousVersion", expectedVersion);
        meta.put("newVersion", saved.version());
        audit.securityEvent(
                actor.userId(),
                "STOREFRONT_CMS_BLOCK_UPDATED",
                "STOREFRONT_CMS_BLOCK",
                UUID.nameUUIDFromBytes(("cms-block:" + slotKey).getBytes()),
                requestIds.current(),
                meta);
        return saved;
    }

    @Transactional
    public SeoConfigResponse updateSeo(String ifMatch, UpdateSeoConfigRequest request) {
        var actor = adminAccess.requireAdmin();
        long expectedVersion = VersionPrecondition.parseRequired(ifMatch);

        SeoConfigResponse current = loadSeoInternal();
        VersionPrecondition.require(expectedVersion, current.version());

        String siteTitle = requireText(request == null ? null : request.siteTitle(), 3, 160, "siteTitle");
        String metaDescription = requireText(request == null ? null : request.metaDescription(), 10, 320, "metaDescription");
        String ogTitle = requireText(
                request == null || request.ogTitle() == null ? siteTitle : request.ogTitle(),
                3, 160, "ogTitle");
        String ogDescription = requireText(
                request == null || request.ogDescription() == null ? metaDescription : request.ogDescription(),
                10, 320, "ogDescription");
        String canonicalBaseUrl = requireText(
                request == null || request.canonicalBaseUrl() == null ? current.canonicalBaseUrl() : request.canonicalBaseUrl(),
                8, 240, "canonicalBaseUrl");
        Instant now = clock.now();

        int updated = jdbc.update(
                """
                update storefront_seo_config
                set site_title = ?, meta_description = ?, og_title = ?, og_description = ?,
                    canonical_base_url = ?, version = version + 1, updated_by_user_id = ?, updated_at = ?
                where config_key = 'DEFAULT' and version = ?
                """,
                siteTitle, metaDescription, ogTitle, ogDescription,
                canonicalBaseUrl, actor.userId(), Timestamp.from(now), expectedVersion);
        if (updated != 1) {
            SeoConfigResponse latest = loadSeoInternal();
            VersionPrecondition.require(expectedVersion, latest.version());
        }

        SeoConfigResponse saved = loadSeoInternal();
        audit.securityEvent(
                actor.userId(),
                "STOREFRONT_SEO_UPDATED",
                "STOREFRONT_SEO_CONFIG",
                SEO_AUDIT_ENTITY_ID,
                requestIds.current(),
                Map.of(
                        "previousVersion", expectedVersion,
                        "newVersion", saved.version(),
                        "siteTitle", saved.siteTitle()));
        return saved;
    }

    private List<CmsBlockResponse> listBlocksInternal(boolean onlyEnabled) {
        String sql = """
                select slot_key, title, subtitle, cta_label, cta_href, enabled, config_json::text as config_text,
                       version, updated_at
                from storefront_cms_blocks
                """ + (onlyEnabled ? " where enabled = true" : "") + " order by slot_key asc";
        return jdbc.query(sql, (rs, idx) -> mapBlock(rs));
    }

    private CmsBlockResponse loadBlockOrThrow(String slotKey) {
        CmsBlockResponse block = jdbc.query(
                """
                select slot_key, title, subtitle, cta_label, cta_href, enabled, config_json::text as config_text,
                       version, updated_at
                from storefront_cms_blocks
                where slot_key = ?
                """,
                rs -> rs.next() ? mapBlock(rs) : null,
                slotKey);
        if (block == null) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "CMS block not found: " + slotKey);
        }
        return block;
    }

    private SeoConfigResponse loadSeoInternal() {
        SeoConfigResponse seo = jdbc.query(
                """
                select config_key, site_title, meta_description, og_title, og_description,
                       canonical_base_url, version, updated_at
                from storefront_seo_config
                where config_key = 'DEFAULT'
                """,
                rs -> rs.next()
                        ? new SeoConfigResponse(
                                rs.getString("config_key"),
                                rs.getString("site_title"),
                                rs.getString("meta_description"),
                                rs.getString("og_title"),
                                rs.getString("og_description"),
                                rs.getString("canonical_base_url"),
                                rs.getLong("version"),
                                VersionPrecondition.format(rs.getLong("version")),
                                rs.getTimestamp("updated_at").toInstant())
                        : null);
        if (seo == null) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "SEO configuration not found.");
        }
        return seo;
    }

    private static CmsBlockResponse mapBlock(java.sql.ResultSet rs) throws java.sql.SQLException {
        long version = rs.getLong("version");
        Map<String, Object> config = parseJsonObject(rs.getString("config_text"));
        return new CmsBlockResponse(
                rs.getString("slot_key"),
                rs.getString("title"),
                rs.getString("subtitle"),
                rs.getString("cta_label"),
                rs.getString("cta_href"),
                rs.getBoolean("enabled"),
                config,
                version,
                VersionPrecondition.format(version),
                rs.getTimestamp("updated_at").toInstant());
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> parseJsonObject(String text) {
        if (text == null || text.isBlank()) {
            return Map.of();
        }
        try {
            JsonNode node = OBJECT_MAPPER.readTree(text);
            if (node != null && node.isObject()) {
                return OBJECT_MAPPER.convertValue(node, Map.class);
            }
        } catch (Exception ignored) {
            // fallback empty
        }
        return Map.of();
    }

    private static String serializeConfig(Map<String, Object> incoming, Map<String, Object> fallback) {
        try {
            return OBJECT_MAPPER.writeValueAsString(incoming != null ? incoming : (fallback != null ? fallback : Map.of()));
        } catch (JsonProcessingException e) {
            return "{}";
        }
    }

    private static String requireSlotKey(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "slotKey is required.");
        }
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private static String requireText(String raw, int min, int max, String field) {
        String t = raw == null ? "" : raw.trim();
        if (t.length() < min || t.length() > max) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY,
                    field + " must be between " + min + " and " + max + " characters.");
        }
        return t;
    }

    private static String trimOrNull(String raw, int max) {
        if (raw == null || raw.isBlank()) return null;
        String t = raw.trim();
        if (t.length() > max) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, "Field exceeds max length " + max);
        }
        return t;
    }

    public record UpdateCmsBlockRequest(
            String title,
            String subtitle,
            String ctaLabel,
            String ctaHref,
            Boolean enabled,
            Map<String, Object> configJson) {}

    public record UpdateSeoConfigRequest(
            String siteTitle,
            String metaDescription,
            String ogTitle,
            String ogDescription,
            String canonicalBaseUrl) {}

    public record CmsBlockResponse(
            String slotKey,
            String title,
            String subtitle,
            String ctaLabel,
            String ctaHref,
            boolean enabled,
            Map<String, Object> configJson,
            long version,
            String etag,
            Instant updatedAt) {}

    public record SeoConfigResponse(
            String configKey,
            String siteTitle,
            String metaDescription,
            String ogTitle,
            String ogDescription,
            String canonicalBaseUrl,
            long version,
            String etag,
            Instant updatedAt) {}

    public record PublicStorefrontCmsResponse(List<CmsBlockResponse> blocks, SeoConfigResponse seo) {}
    public record AdminStorefrontCmsResponse(List<CmsBlockResponse> blocks, SeoConfigResponse seo) {}
}
