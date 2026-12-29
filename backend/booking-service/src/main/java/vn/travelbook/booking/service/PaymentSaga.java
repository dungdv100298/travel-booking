package vn.travelbook.booking.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.booking.dto.BookingViews.Actor;
import vn.travelbook.booking.event.BookingEvents;
import vn.travelbook.booking.model.BookingStatus;
import vn.travelbook.booking.repository.BookingRepository;
import vn.travelbook.booking.repository.BookingRepository.Hold;
import vn.travelbook.booking.repository.InventoryRepository;
import vn.travelbook.booking.repository.SagaRepository;

/**
 * Phần của saga sau khi tiền đã thu: hoặc giữ được phòng, hoặc hoàn tiền, không có kết cục thứ ba.
 * payment-service chưa nhận tiền cho property xác nhận thủ công, nên ở đây luôn xác nhận ngay.
 */
@Component
public class PaymentSaga {

    private static final Logger log = LoggerFactory.getLogger(PaymentSaga.class);

    private final BookingRepository bookings;
    private final InventoryRepository inventory;
    private final SagaRepository sagas;
    private final BookingEvents events;
    private final Clock clock;
    private final Counter late;

    PaymentSaga(
            BookingRepository bookings,
            InventoryRepository inventory,
            SagaRepository sagas,
            BookingEvents events,
            Clock clock,
            MeterRegistry metrics) {
        this.bookings = bookings;
        this.inventory = inventory;
        this.sagas = sagas;
        this.events = events;
        this.clock = clock;
        this.late = metrics.counter("booking.payment.late");
    }

    @Transactional
    public void paid(Long bookingId, Long paymentId, long amount) {
        Instant now = clock.instant();
        Optional<Hold> confirmed = bookings.confirmPending(bookingId, now);
        if (confirmed.isPresent()) {
            Hold hold = confirmed.get();
            inventory.bookHeld(hold.roomTypeId(), hold.stay(), hold.rooms());
            bookings.addHistory(bookingId, BookingStatus.CONFIRMED, Actor.SYSTEM, null, now);
            sagas.paid(bookingId, paymentId, now);
            events.confirmed(hold, paymentId);
            return;
        }
        UUID refundId = UUID.randomUUID();
        if (sagas.startRefund(bookingId, paymentId, refundId, amount, now)) {
            late.increment();
            log.info("Tiền về khi booking {} đã hủy, yêu cầu hoàn {}", bookingId, refundId);
            events.refundLatePayment(bookingId, paymentId, refundId, amount);
        } else {
            log.info("Payment {} của booking {} đã được ghi nhận trước đó", paymentId, bookingId);
        }
    }

    @Transactional
    public void refunded(Long bookingId, UUID refundId) {
        Instant now = clock.instant();
        if (sagas.refunded(bookingId, refundId, now)) {
            bookings.markRefunded(bookingId, now)
                    .orElseThrow(() -> new IllegalStateException("Đã hoàn tiền nhưng booking chưa hủy: " + bookingId));
            bookings.addHistory(bookingId, BookingStatus.REFUNDED, Actor.SYSTEM, null, now);
        }
    }
}
