package vn.covie.admin.api.dto;

import java.time.Instant;
import java.util.UUID;
import vn.covie.location.model.LocationAreaStatus;
import vn.covie.location.model.LocationAreaType;

public record AdminLocationAreaResponse(
        UUID id,
        UUID parentId,
        LocationAreaType areaType,
        String name,
        String slug,
        LocationAreaStatus status,
        int sortOrder,
        Instant createdAt,
        Instant updatedAt
) {}
