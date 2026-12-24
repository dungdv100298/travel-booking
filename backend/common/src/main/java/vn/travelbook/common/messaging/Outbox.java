package vn.travelbook.common.messaging;

import java.time.Clock;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Ghi event cùng transaction với thay đổi nghiệp vụ; {@link OutboxPublisher} gửi lên Kafka sau commit. */
public class Outbox {

    private final JdbcClient jdbc;
    private final JsonMapper json;
    private final Clock clock;

    Outbox(JdbcClient jdbc, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void append(String topic, Object key, String eventType, Object payload) {
        EventEnvelope event =
                new EventEnvelope(UUID.randomUUID(), eventType, 1, clock.instant(), json.valueToTree(payload));
        jdbc.sql("""
                INSERT INTO outbox (event_id, topic, message_key, event_type, body)
                VALUES (:eventId, :topic, :key, :eventType, :body)
                """)
                .param("eventId", event.eventId())
                .param("topic", topic)
                .param("key", key.toString())
                .param("eventType", eventType)
                .param("body", json.writeValueAsString(event))
                .update();
    }
}
