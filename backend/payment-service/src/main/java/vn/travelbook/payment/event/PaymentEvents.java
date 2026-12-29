package vn.travelbook.payment.event;

import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.travelbook.common.messaging.Outbox;
import vn.travelbook.common.messaging.Topics;
import vn.travelbook.payment.repository.PaymentRepository.Payment;

/** Payload mô tả trong docs/contracts/events.yaml. */
@Component
public class PaymentEvents {

    record PaymentCompleted(Long paymentId, Long bookingId, long amount, String method, Instant paidAt) {}

    record RefundCompleted(UUID refundId, Long paymentId, Long bookingId, long amount) {}

    private final Outbox outbox;

    PaymentEvents(Outbox outbox) {
        this.outbox = outbox;
    }

    public void completed(Payment payment, String method, Instant paidAt) {
        outbox.append(Topics.PAYMENT, payment.bookingId(), "PaymentCompleted",
                new PaymentCompleted(payment.id(), payment.bookingId(), payment.amount(), method, paidAt));
    }

    public void refunded(Payment payment, UUID refundId, long amount) {
        outbox.append(Topics.PAYMENT, payment.bookingId(), "RefundCompleted",
                new RefundCompleted(refundId, payment.id(), payment.bookingId(), amount));
    }
}
