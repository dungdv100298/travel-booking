package vn.travelbook.catalog.mapper;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import vn.travelbook.catalog.dto.Views.ManagedProperty;
import vn.travelbook.catalog.dto.Views.ManagedPropertySummary;
import vn.travelbook.catalog.dto.Views.ManagedRoomType;
import vn.travelbook.catalog.dto.Views.Policies;
import vn.travelbook.catalog.dto.Views.PropertyDetail;
import vn.travelbook.catalog.dto.Views.PropertySummary;
import vn.travelbook.catalog.dto.Views.RoomTypeView;
import vn.travelbook.catalog.model.Property;
import vn.travelbook.catalog.model.RoomType;
import vn.travelbook.catalog.repository.CatalogJdbc;
import vn.travelbook.catalog.repository.CatalogJdbc.Amenity;
import vn.travelbook.catalog.repository.RoomTypeRepository;

@Component
public class ViewMapper {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private final CatalogJdbc catalog;
    private final RoomTypeRepository roomTypes;

    ViewMapper(CatalogJdbc catalog, RoomTypeRepository roomTypes) {
        this.catalog = catalog;
        this.roomTypes = roomTypes;
    }

    public List<PropertySummary> summaries(List<Property> properties) {
        Map<String, Amenity> names = amenities();
        Map<Long, List<RoomType>> rooms = roomsOf(properties);
        return properties.stream()
                .map(p -> summary(p, rooms.getOrDefault(p.getId(), List.of()), names))
                .toList();
    }

    public List<ManagedPropertySummary> managedSummaries(List<Property> properties) {
        Map<String, Amenity> names = amenities();
        Map<Long, List<RoomType>> rooms = roomsOf(properties);
        return properties.stream()
                .map(p -> managedSummary(p, rooms.getOrDefault(p.getId(), List.of()), names))
                .toList();
    }

    public PropertyDetail detail(Property p) {
        Map<String, Amenity> names = amenities();
        List<RoomType> active = roomTypes.findByPropertyIdOrderById(p.getId()).stream()
                .filter(RoomType::isActive)
                .toList();
        return new PropertyDetail(
                summary(p, active, names),
                policies(p),
                active.stream().map(r -> roomType(r, names)).toList(),
                p.getUpdatedAt());
    }

    public ManagedProperty managed(Property p) {
        Map<String, Amenity> names = amenities();
        List<RoomType> all = roomTypes.findByPropertyIdOrderById(p.getId());
        return new ManagedProperty(
                managedSummary(p, all, names),
                policies(p),
                all.stream().map(r -> managedRoomType(r, names)).toList());
    }

    public ManagedRoomType managed(RoomType roomType) {
        return managedRoomType(roomType, amenities());
    }

    private Map<String, Amenity> amenities() {
        return catalog.amenities().stream().collect(Collectors.toMap(Amenity::code, Function.identity()));
    }

    private Map<Long, List<RoomType>> roomsOf(List<Property> properties) {
        List<Long> ids = properties.stream().map(Property::getId).toList();
        return ids.isEmpty()
                ? Map.of()
                : roomTypes.findByPropertyIdIn(ids).stream().collect(Collectors.groupingBy(RoomType::getPropertyId));
    }

    private static PropertySummary summary(Property p, List<RoomType> rooms, Map<String, Amenity> names) {
        Long priceFrom = rooms.stream()
                .filter(RoomType::isActive)
                .map(RoomType::getBasePrice)
                .min(Long::compare)
                .orElse(null);
        return new PropertySummary(
                p.getId(),
                p.getSlug(),
                p.getName(),
                p.getType(),
                p.getStarRating(),
                p.getShortDescription(),
                p.getAddress(),
                p.getLatitude(),
                p.getLongitude(),
                List.copyOf(p.getImages()),
                named(p.getAmenities(), names),
                p.getCancellationPolicy(),
                p.getConfirmationMode(),
                priceFrom);
    }

    private static ManagedPropertySummary managedSummary(Property p, List<RoomType> rooms, Map<String, Amenity> names) {
        return new ManagedPropertySummary(
                summary(p, rooms, names),
                p.getSupplierId(),
                p.getSupplierName(),
                p.getStatus(),
                rooms.size(),
                p.getRejectionReason(),
                p.getSubmittedAt(),
                p.getCreatedAt(),
                p.getUpdatedAt(),
                p.getVersion());
    }

    private static Policies policies(Property p) {
        return new Policies(
                p.getDescription(),
                p.getCustomAmenities(),
                format(p.getCheckInTime()),
                format(p.getCheckOutTime()),
                p.getHouseRules());
    }

    private static RoomTypeView roomType(RoomType r, Map<String, Amenity> names) {
        return new RoomTypeView(
                r.getId(),
                r.getName(),
                r.getDescription(),
                r.getAreaSqm(),
                r.getBedType(),
                r.getMaxAdults(),
                r.getMaxChildren(),
                named(r.getAmenities(), names),
                List.copyOf(r.getImages()),
                r.getBasePrice());
    }

    private static ManagedRoomType managedRoomType(RoomType r, Map<String, Amenity> names) {
        return new ManagedRoomType(roomType(r, names), r.getTotalRooms(), r.isActive(), r.getVersion());
    }

    private static List<Amenity> named(List<String> codes, Map<String, Amenity> names) {
        return codes.stream().map(code -> names.getOrDefault(code, new Amenity(code, code))).toList();
    }

    public static String format(LocalTime time) {
        return TIME.format(time);
    }
}
