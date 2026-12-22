package vn.covie.engagement.api.dto;

import java.util.Set;
import java.util.UUID;

public record FollowStatusResponse(Set<UUID> followedMerchantIds) {}
