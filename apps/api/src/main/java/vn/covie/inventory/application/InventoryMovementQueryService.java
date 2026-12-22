package vn.covie.inventory.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.covie.inventory.api.dto.InventoryMovementHistoryItemResponse;
import vn.covie.inventory.api.dto.InventoryMovementHistoryPageResponse;
import vn.covie.inventory.model.InventoryMovementType;
import vn.covie.merchants.model.MerchantLocationEntity;
import vn.covie.merchants.model.MerchantRole;
import vn.covie.merchants.persistence.MerchantLocationRepository;
import vn.covie.merchants.security.MerchantAccess;
import vn.covie.merchants.security.MerchantAccessPolicy;
import vn.covie.merchants.security.MerchantCapability;
import vn.covie.shared.web.ApiException;
import vn.covie.shared.web.ErrorCode;

/**
 * Queries real persisted {@code inventory_movements} rows for a merchant while enforcing
 * {@link MerchantCapability#MANAGE_LOCATION_OFFER} and STAFF location-assignment boundaries.
 */
@Service
public class InventoryMovementQueryService {

    private static final int MAX_PAGE_SIZE = 100;

    private final MerchantAccessPolicy access;
    private final MerchantLocationRepository locations;
    private final NamedParameterJdbcTemplate jdbc;

    public InventoryMovementQueryService(
            MerchantAccessPolicy access,
            MerchantLocationRepository locations,
            NamedParameterJdbcTemplate jdbc
    ) {
        this.access = access;
        this.locations = locations;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public InventoryMovementHistoryPageResponse listMovements(
            UUID merchantId,
            UUID locationId,
            UUID locationVariantId,
            InventoryMovementType movementType,
            Instant from,
            Instant to,
            int page,
            int size
    ) {
        if (page < 0) {
            throw invalid("page must be >= 0.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw invalid("size must be between 1 and " + MAX_PAGE_SIZE + ".");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw invalid("from must not be after to.");
        }

        MerchantAccess granted = access.require(merchantId, MerchantCapability.MANAGE_LOCATION_OFFER);
        boolean restricted = granted.role() == MerchantRole.STAFF;

        List<UUID> visibleLocationIds = (restricted
                ? locations.findAssignedActive(merchantId, granted.membershipId())
                : locations.findAllByMerchantProfileIdAndDeletedAtIsNullOrderByNameAscIdAsc(merchantId))
                .stream()
                .map(MerchantLocationEntity::getId)
                .toList();

        if (locationId != null && !visibleLocationIds.contains(locationId)) {
            // Fail closed so STAFF or foreign queries cannot enumerate hidden locations.
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Location not found.");
        }
        if (visibleLocationIds.isEmpty()) {
            return new InventoryMovementHistoryPageResponse(List.of(), page, size, 0L, false, restricted);
        }

        List<UUID> targetLocationIds = locationId != null ? List.of(locationId) : visibleLocationIds;

        StringBuilder fromWhere = new StringBuilder("""
                from inventory_movements m
                join location_variants lv on lv.id = m.location_variant_id
                join variants v on v.id = lv.variant_id
                join catalog_items ci on ci.id = v.catalog_item_id
                join merchant_locations ml on ml.id = lv.merchant_location_id
                left join users u on u.id = m.actor_user_id
                where ml.merchant_profile_id = :merchantId
                  and ml.deleted_at is null
                  and lv.deleted_at is null
                  and ci.deleted_at is null
                  and ml.id in (:locationIds)
                """);

        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("merchantId", merchantId)
                .addValue("locationIds", targetLocationIds)
                .addValue("limit", size)
                .addValue("offset", (long) page * size);

        if (locationVariantId != null) {
            fromWhere.append(" and m.location_variant_id = :locationVariantId");
            params.addValue("locationVariantId", locationVariantId);
        }
        if (movementType != null) {
            fromWhere.append(" and m.movement_type = :movementType");
            params.addValue("movementType", movementType.name());
        }
        if (from != null) {
            fromWhere.append(" and m.created_at >= :fromTs");
            params.addValue("fromTs", Timestamp.from(from));
        }
        if (to != null) {
            fromWhere.append(" and m.created_at <= :toTs");
            params.addValue("toTs", Timestamp.from(to));
        }

        Long totalObj = jdbc.queryForObject("select count(*) " + fromWhere, params, Long.class);
        long total = totalObj == null ? 0L : totalObj;
        if (total == 0L || (long) page * size >= total) {
            return new InventoryMovementHistoryPageResponse(List.of(), page, size, total, false, restricted);
        }

        String selectSql = """
                select m.id,
                       m.location_variant_id,
                       ci.id as catalog_item_id,
                       ci.name as item_name,
                       v.id as variant_id,
                       v.variant_name,
                       ml.id as location_id,
                       ml.name as location_name,
                       m.movement_type,
                       m.quantity,
                       m.order_id,
                       m.reason_code,
                       m.metadata ->> 'note' as note,
                       m.actor_user_id,
                       u.display_name as actor_display_name,
                       m.created_at
                """ + fromWhere + " order by m.created_at desc, m.id desc limit :limit offset :offset";

        List<InventoryMovementHistoryItemResponse> rows = jdbc.query(
                selectSql,
                params,
                (rs, rowNum) -> {
                    String orderIdRaw = rs.getString("order_id");
                    String actorIdRaw = rs.getString("actor_user_id");
                    String actorName = rs.getString("actor_display_name");
                    return new InventoryMovementHistoryItemResponse(
                            UUID.fromString(rs.getString("id")),
                            UUID.fromString(rs.getString("location_variant_id")),
                            UUID.fromString(rs.getString("catalog_item_id")),
                            rs.getString("item_name"),
                            UUID.fromString(rs.getString("variant_id")),
                            rs.getString("variant_name"),
                            UUID.fromString(rs.getString("location_id")),
                            rs.getString("location_name"),
                            InventoryMovementType.valueOf(rs.getString("movement_type")),
                            rs.getLong("quantity"),
                            orderIdRaw == null ? null : UUID.fromString(orderIdRaw),
                            rs.getString("reason_code"),
                            rs.getString("note"),
                            actorIdRaw == null ? null : UUID.fromString(actorIdRaw),
                            actorName == null || actorName.isBlank() ? "Hệ thống" : actorName,
                            rs.getTimestamp("created_at").toInstant()
                    );
                }
        );

        boolean hasMore = (long) (page + 1) * size < total;
        return new InventoryMovementHistoryPageResponse(rows, page, size, total, hasMore, restricted);
    }

    private static ApiException invalid(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
}
