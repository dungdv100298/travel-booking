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

    record BookingConfirmed(
            Long bookingId,
            String code,
            UUID clientId,
            UUID supplierId,
            Long propertyId,
            Long roomTypeId,
            LocalDate checkIn,
            LocalDate checkOut,
            int rooms,
            Long paymentId) {}

    record RefundRequested(UUID refundId, Long paymentId, Long bookingId, long amount, String reason) {}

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

    /** Không phát InventoryChanged vì số phòng trống không đổi. */
    public void confirmed(Hold hold, Long paymentId) {
        outbox.append(Topics.BOOKING, hold.id(), "BookingConfirmed", new BookingConfirmed(
                hold.id(), hold.code(), hold.clientId(), hold.supplierId(), hold.propertyId(), hold.roomTypeId(),
                hold.checkIn(), hold.checkOut(), hold.rooms(), paymentId));
    }

    /** Tiền về khi booking đã hủy: yêu cầu payment-service hoàn 100%. */
    public void refundLatePayment(Long bookingId, Long paymentId, UUID refundId, long amount) {
        outbox.append(Topics.PAYMENT_COMMANDS, bookingId, "RefundRequested",
                new RefundRequested(refundId, paymentId, bookingId, amount, "LATE_PAYMENT"));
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
