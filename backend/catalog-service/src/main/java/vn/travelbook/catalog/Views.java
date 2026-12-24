package vn.travelbook.catalog;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import vn.travelbook.catalog.CatalogJdbc.Amenity;

/** Dữ liệu trả về, khớp docs/contracts/catalog.yaml. */
final class Views {

    private Views() {}

    record PropertySummary(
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

    record PropertySearchPage(List<PropertySummary> items, int page, int size, long totalItems, int totalPages) {}

    record RoomTypeView(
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

    record Policies(
            String description,
            List<String> customAmenities,
            String checkInTime,
            String checkOutTime,
            List<String> houseRules) {}

    record PropertyDetail(
            @JsonUnwrapped PropertySummary summary,
            @JsonUnwrapped Policies policies,
            List<RoomTypeView> roomTypes,
            Instant updatedAt) {}

    record ManagedRoomType(@JsonUnwrapped RoomTypeView roomType, int totalRooms, boolean active, long version) {}

    record ManagedPropertySummary(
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

    record ManagedProperty(
            @JsonUnwrapped ManagedPropertySummary summary,
            @JsonUnwrapped Policies policies,
            List<ManagedRoomType> roomTypes) {}
}
