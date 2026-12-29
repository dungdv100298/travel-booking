package vn.travelbook.booking.service;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.booking.dto.BookingViews.Actor;
import vn.travelbook.booking.event.BookingEvents;
import vn.travelbook.booking.model.BookingStatus;
import vn.travelbook.booking.repository.BookingRepository;
import vn.travelbook.booking.repository.BookingRepository.Hold;
import vn.travelbook.booking.repository.InventoryRepository;
import vn.travelbook.booking.repository.SagaRepository;

/** Dùng chung cho khách hủy và job hết hạn, nên phòng luôn được nhả đúng một lần. */
@Component
public class BookingCancellation {

    private final BookingRepository bookings;
    private final InventoryRepository inventory;
    private final SagaRepository sagas;
    private final BookingEvents events;
    private final Clock clock;

    BookingCancellation(
            BookingRepository bookings,
            InventoryRepository inventory,
            SagaRepository sagas,
            BookingEvents events,
            Clock clock) {
        this.bookings = bookings;
        this.inventory = inventory;
        this.sagas = sagas;
        this.events = events;
        this.clock = clock;
    }

    /** Trả về false nếu booking không còn PENDING. */
    @Transactional
    public boolean cancel(Long bookingId, Actor actor, String reason) {
        Instant now = clock.instant();
        Optional<Hold> cancelled = bookings.cancelPending(bookingId, now);
        cancelled.ifPresent(hold -> {
            inventory.releaseHeld(hold.roomTypeId(), hold.stay(), hold.rooms());
            bookings.addHistory(bookingId, BookingStatus.CANCELLED, actor, reason, now);
            sagas.finish(bookingId, now);
            events.cancelled(hold, actor, reason);
        });
        return cancelled.isPresent();
    }
}
