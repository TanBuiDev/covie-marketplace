package vn.covie.engagement.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

public record BatchFavoriteStatusRequest(
        @NotNull @Size(max = 100, message = "Tối đa 100 sản phẩm mỗi lần truy vấn") List<@NotNull UUID> itemIds) {}
