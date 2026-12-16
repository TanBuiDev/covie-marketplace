package vn.covie.admin.api.dto;

import vn.covie.location.model.LocationAreaStatus;

public record UpdateLocationAreaStatusRequest(
        LocationAreaStatus status
) {}
