package vn.travelbook.catalog.service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;
import org.springframework.data.domain.Limit;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.catalog.dto.PropertyInput;
import vn.travelbook.catalog.dto.RoomTypeInput;
import vn.travelbook.catalog.dto.Views.ManagedProperty;
import vn.travelbook.catalog.dto.Views.ManagedPropertySummary;
import vn.travelbook.catalog.dto.Views.ManagedRoomType;
import vn.travelbook.catalog.event.CatalogEvents;
import vn.travelbook.catalog.mapper.ViewMapper;
import vn.travelbook.catalog.model.Property;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.model.RoomType;
import vn.travelbook.catalog.repository.CatalogJdbc;
import vn.travelbook.catalog.repository.PropertyRepository;
import vn.travelbook.catalog.repository.RoomTypeRepository;
import vn.travelbook.catalog.util.Slugs;
import vn.travelbook.common.security.CurrentUser;
import vn.travelbook.common.web.ApiException;
import vn.travelbook.common.web.CursorPage;
import vn.travelbook.common.web.Cursors;

@Service
@Transactional
@PreAuthorize("hasAuthority('property:write')")
public class SupplierPropertyService {

    private static final int MIN_IMAGES = 5;
    private static final int MIN_DESCRIPTION = 100;

    private final PropertyRepository properties;
    private final RoomTypeRepository roomTypes;
    private final CatalogJdbc catalog;
    private final CatalogEvents events;
    private final ViewMapper mapper;
    private final Clock clock;

    SupplierPropertyService(
            PropertyRepository properties,
            RoomTypeRepository roomTypes,
            CatalogJdbc catalog,
            CatalogEvents events,
            ViewMapper mapper,
            Clock clock) {
        this.properties = properties;
        this.roomTypes = roomTypes;
        this.catalog = catalog;
        this.events = events;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CursorPage<ManagedPropertySummary> list(CurrentUser supplier, PropertyStatus status, String cursor, int limit) {
        Long before = Cursors.decode(cursor);
        List<Property> rows = properties.findMine(
                supplier.id(), status, before == null ? Long.MAX_VALUE : before, Limit.of(limit + 1));
        return CursorPage.of(mapper.managedSummaries(rows), limit, item -> item.summary().id());
    }

    @Transactional(readOnly = true)
    public ManagedProperty get(CurrentUser supplier, Long id) {
        return mapper.managed(owned(supplier, id));
    }

    public ManagedProperty create(CurrentUser supplier, PropertyInput input) {
        requireKnownAmenities(input.amenities());
        Property property =
                properties.saveAndFlush(new Property(supplier, newSlug(input.name()), input, clock.instant()));
        events.propertyUpdated(property);
        return mapper.managed(property);
    }

    public ManagedProperty update(CurrentUser supplier, Long id, PropertyInput input) {
        Property property = owned(supplier, id);
        requireVersion(Property.class, id, property.getVersion(), input.version());
        requireKnownAmenities(input.amenities());
        Instant now = clock.instant();
        boolean needsReview = property.update(input, now);
        if (property.isUnderReviewOrLive()) {
            requireComplete(property);
        }
        properties.saveAndFlush(property);
        if (needsReview) {
            catalog.logReview(id, "RESUBMITTED_BY_EDIT", supplier, null, now);
        }
        events.propertyUpdated(property);
        return mapper.managed(property);
    }

    public ManagedProperty submit(CurrentUser supplier, Long id) {
        Property property = owned(supplier, id);
        if (property.isUnderReviewOrLive()) {
            throw ApiException.conflict("INVALID_STATUS", "Chỗ ở này đã được gửi duyệt");
        }
        requireComplete(property);
        Instant now = clock.instant();
        if (properties.submit(id, property.getVersion(), now) == 0) {
            throw new ObjectOptimisticLockingFailureException(Property.class, id);
        }
        catalog.logReview(id, "SUBMITTED", supplier, null, now);
        Property submitted = owned(supplier, id);
        events.propertyUpdated(submitted);
        return mapper.managed(submitted);
    }

    public ManagedRoomType createRoomType(CurrentUser supplier, Long propertyId, RoomTypeInput input) {
        owned(supplier, propertyId);
        requireKnownAmenities(input.amenities());
        RoomType roomType = roomTypes.saveAndFlush(new RoomType(propertyId, input, clock.instant()));
        events.roomTypeUpdated(roomType);
        return mapper.managed(roomType);
    }

    public ManagedRoomType updateRoomType(CurrentUser supplier, Long propertyId, Long roomTypeId, RoomTypeInput input) {
        owned(supplier, propertyId);
        RoomType roomType = roomTypes
                .findByIdAndPropertyId(roomTypeId, propertyId)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy loại phòng"));
        requireVersion(RoomType.class, roomTypeId, roomType.getVersion(), input.version());
        requireKnownAmenities(input.amenities());
        roomType.update(input, clock.instant());
        roomTypes.saveAndFlush(roomType);
        events.roomTypeUpdated(roomType);
        return mapper.managed(roomType);
    }

    private Property owned(CurrentUser supplier, Long id) {
        return properties
                .findByIdAndSupplierId(id, supplier.id())
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy chỗ ở"));
    }

    private static void requireVersion(Class<?> type, Long id, long current, Long requested) {
        if (requested == null) {
            throw ApiException.invalid("version", "Không được để trống");
        }
        if (requested != current) {
            throw new ObjectOptimisticLockingFailureException(type, id);
        }
    }

    private void requireKnownAmenities(List<String> codes) {
        Set<String> unknown = new HashSet<>(codes);
        catalog.amenities().forEach(amenity -> unknown.remove(amenity.code()));
        if (!unknown.isEmpty()) {
            throw ApiException.invalid(
                    "amenities", "Mã không tồn tại: " + unknown.stream().sorted().collect(Collectors.joining(", ")));
        }
    }

    private void requireComplete(Property property) {
        List<ApiException.FieldError> errors = new ArrayList<>();
        if (property.getImages().size() < MIN_IMAGES) {
            errors.add(new ApiException.FieldError("images", "Cần ít nhất " + MIN_IMAGES + " ảnh"));
        }
        if (property.getDescription().strip().length() < MIN_DESCRIPTION) {
            errors.add(new ApiException.FieldError("description", "Cần ít nhất " + MIN_DESCRIPTION + " ký tự"));
        }
        if (property.getLatitude() == null || property.getLongitude() == null) {
            errors.add(new ApiException.FieldError("location", "Cần chọn vị trí trên bản đồ"));
        }
        if (!roomTypes.existsByPropertyIdAndActiveTrue(property.getId())) {
            errors.add(new ApiException.FieldError("roomTypes", "Cần ít nhất một loại phòng đang hoạt động"));
        }
        if (!errors.isEmpty()) {
            throw ApiException.unprocessable("PROPERTY_INCOMPLETE", "Chỗ ở chưa đủ thông tin để gửi duyệt")
                    .with("errors", errors);
        }
    }

    /** Ràng buộc unique trong database là lớp bảo vệ cuối khi hai người tạo cùng tên cùng lúc. */
    private String newSlug(String name) {
        String slug = Slugs.slugify(name);
        if (slug.matches("\\d*")) {
            slug = ("cho-o-" + slug).replaceAll("-$", "");
        }
        return properties.existsBySlug(slug)
                ? slug + "-" + Integer.toHexString(ThreadLocalRandom.current().nextInt(0x100000, 0x1000000))
                : slug;
    }
}
