package vn.travelbook.booking.event;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.booking.repository.CatalogRefs;
import vn.travelbook.booking.repository.CatalogRefs.PropertyRef;
import vn.travelbook.booking.repository.CatalogRefs.RoomTypeRef;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.ProcessedEvents;
import vn.travelbook.common.messaging.Topics;

@Component
class CatalogEventListener {

    private static final String CONSUMER = "booking-service";

    private final CatalogRefs refs;
    private final ProcessedEvents processed;
    private final JsonMapper json;

    CatalogEventListener(CatalogRefs refs, ProcessedEvents processed, JsonMapper json) {
        this.refs = refs;
        this.processed = processed;
        this.json = json;
    }

    @KafkaListener(topics = Topics.CATALOG, groupId = CONSUMER)
    @Transactional
    public void onCatalogEvent(String message) {
        EventEnvelope event = json.readValue(message, EventEnvelope.class);
        if (!processed.markProcessed(CONSUMER, event.eventId())) {
            return;
        }
        switch (event.eventType()) {
            case "PropertyUpdated" -> refs.save(json.treeToValue(event.payload(), PropertyRef.class));
            case "RoomTypeUpdated" -> refs.save(json.treeToValue(event.payload(), RoomTypeRef.class));
            default -> { /* Loại event mới mà service này chưa cần. */ }
        }
    }
}
