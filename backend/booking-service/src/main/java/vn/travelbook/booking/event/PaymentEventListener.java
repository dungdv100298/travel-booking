package vn.travelbook.booking.event;

import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.booking.service.PaymentSaga;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.ProcessedEvents;
import vn.travelbook.common.messaging.Topics;

@Component
class PaymentEventListener {

    private static final String CONSUMER = "booking-service";

    record PaymentCompleted(Long bookingId, Long paymentId, long amount) {}

    record RefundCompleted(Long bookingId, UUID refundId) {}

    private final PaymentSaga saga;
    private final ProcessedEvents processed;
    private final JsonMapper json;

    PaymentEventListener(PaymentSaga saga, ProcessedEvents processed, JsonMapper json) {
        this.saga = saga;
        this.processed = processed;
        this.json = json;
    }

    @KafkaListener(topics = Topics.PAYMENT, groupId = CONSUMER)
    @Transactional
    public void onPaymentEvent(String message) {
        EventEnvelope event = json.readValue(message, EventEnvelope.class);
        if (!processed.markProcessed(CONSUMER, event.eventId())) {
            return;
        }
        switch (event.eventType()) {
            case "PaymentCompleted" -> {
                PaymentCompleted paid = json.treeToValue(event.payload(), PaymentCompleted.class);
                saga.paid(paid.bookingId(), paid.paymentId(), paid.amount());
            }
            case "RefundCompleted" -> {
                RefundCompleted refund = json.treeToValue(event.payload(), RefundCompleted.class);
                saga.refunded(refund.bookingId(), refund.refundId());
            }
            default -> { /* Loại event mới mà service này chưa cần. */ }
        }
    }
}
