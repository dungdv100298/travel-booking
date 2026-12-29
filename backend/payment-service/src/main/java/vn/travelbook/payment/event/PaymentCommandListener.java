package vn.travelbook.payment.event;

import java.util.UUID;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.ProcessedEvents;
import vn.travelbook.common.messaging.Topics;
import vn.travelbook.payment.model.RefundReason;
import vn.travelbook.payment.service.RefundService;

/** Lệnh của saga đặt phòng. */
@Component
class PaymentCommandListener {

    private static final String CONSUMER = "payment-service";

    record RefundRequested(UUID refundId, Long paymentId, Long bookingId, long amount, RefundReason reason) {}

    private final RefundService refunds;
    private final ProcessedEvents processed;
    private final JsonMapper json;

    PaymentCommandListener(RefundService refunds, ProcessedEvents processed, JsonMapper json) {
        this.refunds = refunds;
        this.processed = processed;
        this.json = json;
    }

    @KafkaListener(topics = Topics.PAYMENT_COMMANDS, groupId = CONSUMER)
    @Transactional
    public void onCommand(String message) {
        EventEnvelope event = json.readValue(message, EventEnvelope.class);
        if (!processed.markProcessed(CONSUMER, event.eventId())) {
            return;
        }
        if (event.eventType().equals("RefundRequested")) {
            RefundRequested command = json.treeToValue(event.payload(), RefundRequested.class);
            refunds.request(command.refundId(), command.paymentId(), command.amount(), command.reason());
        }
    }
}
