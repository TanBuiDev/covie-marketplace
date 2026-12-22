package vn.covie.engagement.api.dto;

import java.util.Set;
import java.util.UUID;

public record FavoriteStatusResponse(Set<UUID> favoritedItemIds) {}
