package vn.travelbook.booking.event;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.travelbook.booking.dto.BookingViews.Actor;
import vn.travelbook.booking.repository.BookingRepository.Hold;
import vn.travelbook.common.messaging.Outbox;
import vn.travelbook.common.messaging.Topics;

/** Payload mô tả trong docs/contracts/events.yaml. Không đưa tên, email, số điện thoại của khách vào event. */
@Component
public class BookingEvents {

    record BookingCreated(
            Long bookingId,
            String code,
            UUID clientId,
            UUID supplierId,
            Long propertyId,
            Long roomTypeId,
            LocalDate checkIn,
            LocalDate checkOut,
            int rooms,
            long totalAmount,
            Instant expiresAt) {}

    record BookingCancelled(
            Long bookingId,
            String code,
            UUID clientId,
            UUID supplierId,
            Long roomTypeId,
            LocalDate checkIn,
            LocalDate checkOut,
            int rooms,
            Actor cancelledBy,
            String reason) {}

    private final Outbox outbox;

    BookingEvents(Outbox outbox) {
        this.outbox = outbox;
    }

    public void created(Hold hold, long totalAmount, Instant expiresAt) {
        outbox.append(Topics.BOOKING, hold.id(), "BookingCreated", new BookingCreated(
                hold.id(), hold.code(), hold.clientId(), hold.supplierId(), hold.propertyId(), hold.roomTypeId(),
                hold.checkIn(), hold.checkOut(), hold.rooms(), totalAmount, expiresAt));
        inventoryChanged(hold);
    }

    public void cancelled(Hold hold, Actor by, String reason) {
        outbox.append(Topics.BOOKING, hold.id(), "BookingCancelled", new BookingCancelled(
                hold.id(), hold.code(), hold.clientId(), hold.supplierId(), hold.roomTypeId(),
                hold.checkIn(), hold.checkOut(), hold.rooms(), by, reason));
        inventoryChanged(hold);
    }

    private void inventoryChanged(Hold hold) {
        outbox.append(Topics.INVENTORY, hold.roomTypeId(), "InventoryChanged", new InventoryChanged(
                hold.roomTypeId(), hold.propertyId(), hold.checkIn(), hold.checkOut().minusDays(1)));
    }
}
