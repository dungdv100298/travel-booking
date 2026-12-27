package vn.travelbook.catalog.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import vn.travelbook.catalog.model.Address;
import vn.travelbook.catalog.model.CancellationPolicy;
import vn.travelbook.catalog.model.ConfirmationMode;
import vn.travelbook.catalog.model.Image;
import vn.travelbook.catalog.model.PropertyType;

/** {@code version} chỉ dùng khi sửa. */
public record PropertyInput(
        @NotBlank @Size(min = 3, max = 200) String name,
        @NotNull PropertyType type,
        @Min(1) @Max(5) Integer starRating,
        @NotBlank @Size(max = 150) String shortDescription,
        @NotNull @Size(max = 10_000) String description,
        @NotNull @Valid Address address,
        @DecimalMin("-90") @DecimalMax("90") Double latitude,
        @DecimalMin("-180") @DecimalMax("180") Double longitude,
        @Size(max = 50) List<@NotNull @Valid Image> images,
        @Size(max = 50) List<@NotNull String> amenities,
        @Size(max = 30) List<@NotBlank @Size(max = 100) String> customAmenities,
        @NotNull @Pattern(regexp = TIME) String checkInTime,
        @NotNull @Pattern(regexp = TIME) String checkOutTime,
        @NotNull CancellationPolicy cancellationPolicy,
        @NotNull ConfirmationMode confirmationMode,
        @Size(max = 30) List<@NotBlank @Size(max = 200) String> houseRules,
        Long version) {

    private static final String TIME = "([01]\\d|2[0-3]):[0-5]\\d";

    public PropertyInput {
        name = name == null ? null : name.strip();
        images = images == null ? List.of() : images;
        amenities = amenities == null ? List.of() : amenities.stream().distinct().toList();
        customAmenities = customAmenities == null ? List.of() : customAmenities;
        houseRules = houseRules == null ? List.of() : houseRules;
    }
}
