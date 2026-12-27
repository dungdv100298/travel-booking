package vn.travelbook.catalog.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.travelbook.catalog.model.Address;
import vn.travelbook.catalog.model.CancellationPolicy;
import vn.travelbook.catalog.model.ConfirmationMode;
import vn.travelbook.catalog.model.Image;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.model.PropertyType;
import vn.travelbook.catalog.repository.CatalogJdbc.Amenity;

/** Dữ liệu trả về, khớp docs/contracts/catalog.yaml. */
public final class Views {

    private Views() {}

    public record PropertySummary(
            Long id,
            String slug,
            String name,
            PropertyType type,
            Integer starRating,
            String shortDescription,
            Address address,
            Double latitude,
            Double longitude,
            List<Image> images,
            List<Amenity> amenities,
            CancellationPolicy cancellationPolicy,
            ConfirmationMode confirmationMode,
            Long priceFrom) {}

    public record PropertySearchPage(List<PropertySummary> items, int page, int size, long totalItems, int totalPages) {}

    public record RoomTypeView(
            Long id,
            String name,
            String description,
            Integer areaSqm,
            String bedType,
            int maxAdults,
            int maxChildren,
            List<Amenity> amenities,
            List<Image> images,
            long basePrice) {}

    public record Policies(
            String description,
            List<String> customAmenities,
            String checkInTime,
            String checkOutTime,
            List<String> houseRules) {}

    public record PropertyDetail(
            @JsonUnwrapped PropertySummary summary,
            @JsonUnwrapped Policies policies,
            List<RoomTypeView> roomTypes,
            Instant updatedAt) {}

    public record ManagedRoomType(@JsonUnwrapped RoomTypeView roomType, int totalRooms, boolean active, long version) {}

    public record ManagedPropertySummary(
            @JsonUnwrapped PropertySummary summary,
            UUID supplierId,
            String supplierName,
            PropertyStatus status,
            int roomTypeCount,
            String rejectionReason,
            Instant submittedAt,
            Instant createdAt,
            Instant updatedAt,
            long version) {}

    public record ManagedProperty(
            @JsonUnwrapped ManagedPropertySummary summary,
            @JsonUnwrapped Policies policies,
            List<ManagedRoomType> roomTypes) {}
}
