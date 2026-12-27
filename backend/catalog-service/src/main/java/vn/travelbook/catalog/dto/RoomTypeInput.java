package vn.travelbook.catalog.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import vn.travelbook.catalog.model.Image;

/** {@code version} chỉ dùng khi sửa. */
public record RoomTypeInput(
        @NotBlank @Size(max = 200) String name,
        @Size(max = 5000) String description,
        @Min(1) @Max(10_000) Integer areaSqm,
        @NotBlank @Size(max = 100) String bedType,
        @NotNull @Min(1) @Max(50) Integer maxAdults,
        @NotNull @Min(0) @Max(50) Integer maxChildren,
        @Size(max = 50) List<@NotNull String> amenities,
        @Size(max = 50) List<@NotNull @Valid Image> images,
        @NotNull @Min(1) @Max(10_000) Integer totalRooms,
        @NotNull @Min(1_000) @Max(1_000_000_000) Long basePrice,
        Boolean active,
        Long version) {

    public RoomTypeInput {
        description = description == null ? "" : description;
        amenities = amenities == null ? List.of() : amenities.stream().distinct().toList();
        images = images == null ? List.of() : images;
        active = active == null || active;
    }
}
