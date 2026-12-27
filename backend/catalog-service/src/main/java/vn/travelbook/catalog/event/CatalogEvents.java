package vn.travelbook.catalog.event;

import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.travelbook.catalog.mapper.ViewMapper;
import vn.travelbook.catalog.model.CancellationPolicy;
import vn.travelbook.catalog.model.ConfirmationMode;
import vn.travelbook.catalog.model.Property;
import vn.travelbook.catalog.model.PropertyStatus;
import vn.travelbook.catalog.model.PropertyType;
import vn.travelbook.catalog.model.RoomType;
import vn.travelbook.common.messaging.Outbox;
import vn.travelbook.common.messaging.Topics;

/** Payload mô tả trong docs/contracts/events.yaml. Key luôn là propertyId để giữ thứ tự trong một property. */
@Component
public class CatalogEvents {

    record PropertyUpdated(
            Long propertyId,
            long version,
            UUID supplierId,
            PropertyStatus status,
            String slug,
            String name,
            PropertyType type,
            Integer starRating,
            String address,
            String city,
            String imageUrl,
            String checkInTime,
            String checkOutTime,
            CancellationPolicy cancellationPolicy,
            ConfirmationMode confirmationMode) {}

    record RoomTypeUpdated(
            Long roomTypeId,
            long version,
            Long propertyId,
            String name,
            int maxAdults,
            int maxChildren,
            int totalRooms,
            long basePrice,
            boolean active) {}

    private final Outbox outbox;

    CatalogEvents(Outbox outbox) {
        this.outbox = outbox;
    }

    public void propertyUpdated(Property p) {
        outbox.append(Topics.CATALOG, p.getId(), "PropertyUpdated", new PropertyUpdated(
                p.getId(),
                p.getVersion(),
                p.getSupplierId(),
                p.getStatus(),
                p.getSlug(),
                p.getName(),
                p.getType(),
                p.getStarRating(),
                p.getAddress().singleLine(),
                p.getAddress().city(),
                p.getImages().isEmpty() ? null : p.getImages().getFirst().url(),
                ViewMapper.format(p.getCheckInTime()),
                ViewMapper.format(p.getCheckOutTime()),
                p.getCancellationPolicy(),
                p.getConfirmationMode()));
    }

    public void roomTypeUpdated(RoomType r) {
        outbox.append(Topics.CATALOG, r.getPropertyId(), "RoomTypeUpdated", new RoomTypeUpdated(
                r.getId(),
                r.getVersion(),
                r.getPropertyId(),
                r.getName(),
                r.getMaxAdults(),
                r.getMaxChildren(),
                r.getTotalRooms(),
                r.getBasePrice(),
                r.isActive()));
    }
}
