package vn.travelbook.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.booking.repository.CatalogRefs.PropertyRef;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.Outbox;
import vn.travelbook.common.messaging.Topics;

class MessagingTest extends IntegrationTest {

    @Autowired
    KafkaTemplate<String, String> kafka;

    @Autowired
    JsonMapper json;

    @Autowired
    Outbox outbox;

    @Autowired
    TransactionTemplate tx;

    @Test
    void duplicateEventIsProcessedOnce() {
        long id = nextId();
        UUID eventId = UUID.randomUUID();
        String message = event(eventId, property(id, 1, supplier, "APPROVED"));
        kafka.send(Topics.CATALOG, Long.toString(id), message);
        awaitVersion(id, 1);
        // Xóa bản sao để thấy được lần gửi thứ hai có bị xử lý lại hay không.
        jdbc.sql("DELETE FROM property_ref WHERE property_id = ?").param(id).update();

        kafka.send(Topics.CATALOG, Long.toString(id), message);
        long marker = sendMarker(id);

        awaitVersion(marker, 1);
        assertThat(refs.property(id)).isEmpty();
        assertThat(jdbc.sql("SELECT count(*) FROM processed_event WHERE event_id = ?").param(eventId).query(Long.class).single())
                .isEqualTo(1);
    }

    @Test
    void olderVersionDoesNotOverwriteNewer() {
        long id = nextId();
        kafka.send(Topics.CATALOG, Long.toString(id), event(UUID.randomUUID(), property(id, 5, supplier, "APPROVED")));
        kafka.send(Topics.CATALOG, Long.toString(id), event(UUID.randomUUID(), property(id, 4, supplier, "DRAFT")));

        awaitVersion(sendMarker(id), 1);
        assertThat(refs.property(id)).get().extracting(PropertyRef::version, PropertyRef::status).containsExactly(5L, "APPROVED");
    }

    @Test
    void malformedMessageGoesToDeadLetterAndDoesNotBlockOthers() {
        String key = Long.toString(nextId());
        String broken = "{hỏng " + key;
        kafka.send(Topics.CATALOG, key, broken);

        awaitVersion(sendMarker(Long.parseLong(key)), 1);
        assertThat(consumeUntil(Topics.CATALOG + Topics.DLT_SUFFIX, key).value()).isEqualTo(broken);
    }

    @Test
    void bookingEventsReachKafkaInOrder() {
        long id = book(client, openRoomType(1), DAY, DAY.plusDays(1)).id();
        cancel(client, id);

        try (KafkaConsumer<String, String> consumer = consumer(Topics.BOOKING)) {
            List<ConsumerRecord<String, String>> seen = new java.util.ArrayList<>();
            await().atMost(Duration.ofSeconds(20)).until(() -> {
                consumer.poll(Duration.ofMillis(200)).forEach(r -> {
                    if (r.key().equals(Long.toString(id))) {
                        seen.add(r);
                    }
                });
                return seen.size() >= 2;
            });
            assertThat(seen).extracting(r -> json.readTree(r.value()).path("eventType").asString())
                    .containsExactly("BookingCreated", "BookingCancelled");
            assertThat(seen.getFirst().value()).doesNotContain("a@example.com", "0912345678", "Nguyễn Văn A");
        }
        await().untilAsserted(() -> assertThat(jdbc.sql("SELECT count(*) FROM outbox WHERE message_key = ? AND published_at IS NULL")
                .param(Long.toString(id)).query(Long.class).single()).isZero());
    }

    @Test
    void rollbackLeavesNoEvent() {
        tx.executeWithoutResult(status -> {
            outbox.append(Topics.BOOKING, "rollback-test", "BookingCreated", Map.of());
            status.setRollbackOnly();
        });

        assertThat(jdbc.sql("SELECT count(*) FROM outbox WHERE message_key = 'rollback-test'").query(Long.class).single()).isZero();
    }

    private String event(UUID eventId, PropertyRef payload) {
        return json.writeValueAsString(
                new EventEnvelope(eventId, "PropertyUpdated", 1, Instant.now(), json.valueToTree(payload)));
    }

    /** Gửi tiếp một event khác cùng key: khi nó được xử lý thì mọi event trước đó trong partition đã xong. */
    private long sendMarker(long key) {
        long marker = nextId();
        kafka.send(Topics.CATALOG, Long.toString(key), event(UUID.randomUUID(), property(marker, 1, supplier, "DRAFT")));
        return marker;
    }

    private void awaitVersion(long propertyId, long version) {
        await().atMost(Duration.ofSeconds(20))
                .until(() -> refs.property(propertyId).filter(p -> p.version() == version).isPresent());
    }

    private ConsumerRecord<String, String> consumeUntil(String topic, String key) {
        try (KafkaConsumer<String, String> consumer = consumer(topic)) {
            ConsumerRecord<String, String>[] found = new ConsumerRecord[1];
            await().atMost(Duration.ofSeconds(20)).until(() -> {
                consumer.poll(Duration.ofMillis(200)).forEach(r -> {
                    if (key.equals(r.key())) {
                        found[0] = r;
                    }
                });
                return found[0] != null;
            });
            return found[0];
        }
    }

    private static KafkaConsumer<String, String> consumer(String topic) {
        KafkaConsumer<String, String> consumer = new KafkaConsumer<>(
                Map.of("bootstrap.servers", KAFKA.getBootstrapServers(), "group.id", UUID.randomUUID().toString(),
                        "auto.offset.reset", "earliest"),
                new StringDeserializer(), new StringDeserializer());
        consumer.subscribe(List.of(topic));
        return consumer;
    }
}
