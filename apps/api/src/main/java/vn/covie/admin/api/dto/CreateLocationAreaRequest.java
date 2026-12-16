package vn.covie.admin.api.dto;

import java.util.UUID;
import vn.covie.location.model.LocationAreaType;

public record CreateLocationAreaRequest(
        UUID parentId,
        LocationAreaType areaType,
        String name,
        String slug,
        int sortOrder
) {}
