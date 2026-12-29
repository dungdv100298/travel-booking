package vn.travelbook.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.locks.LockSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.core.KafkaTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.booking.job.HoldExpiryJob;
import vn.travelbook.booking.service.PaymentSaga;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.Topics;

class PaymentSagaTest extends IntegrationTest {

    private static final long AMOUNT = 1_955_000;

    @Autowired
    KafkaTemplate<String, String> kafka;

    @Autowired
    JsonMapper json;

    @Autowired
    PaymentSaga saga;

    @Autowired
    HoldExpiryJob expiryJob;

    @Test
    void paymentConfirmsBookingAndMovesRooms() {
        long room = openRoomType(2);
        long booking = book(client, room, DAY, DAY.plusDays(2)).id();
        String message = event("PaymentCompleted", paid(booking));

        // Cùng một event đến hai lần, rồi event khác nội dung giống hệt.
        kafka.send(Topics.PAYMENT, Long.toString(booking), message);
        kafka.send(Topics.PAYMENT, Long.toString(booking), message);
        kafka.send(Topics.PAYMENT, Long.toString(booking), event("PaymentCompleted", paid(booking)));
        awaitStatus(booking, "CONFIRMED");
        awaitProcessed(booking);

        assertThat(heldNights(room)).isZero();
        assertThat(bookedNights(room)).isEqualTo(2);
        Response detail = getBooking(client, booking);
        assertThat(detail.<List<String>>json("$.statusHistory[*].status")).containsExactly("PENDING", "CONFIRMED");
        assertThat(detail.<Boolean>json("$.canCancel")).isFalse();
        assertThat(cancel(client, booking).code()).isEqualTo("BOOKING_NOT_PENDING");
        assertThat(outbox(Topics.BOOKING, booking, "BookingConfirmed")).hasSize(1);
        assertThat(outbox(Topics.PAYMENT_COMMANDS, booking, "RefundRequested")).isEmpty();
        assertThat(step(booking)).isEqualTo("DONE");
    }

    @Test
    void lateMoneyIsRefundedAndRoomStaysFree() {
        long room = openRoomType(1);
        long booking = book(client, room, DAY, DAY.plusDays(2)).id();
        cancel(client, booking);
        long next = book(UUID.randomUUID(), room, DAY, DAY.plusDays(2)).id();

        kafka.send(Topics.PAYMENT, Long.toString(booking), event("PaymentCompleted", paid(booking)));
        await().atMost(Duration.ofSeconds(20)).until(() -> step(booking).equals("REFUNDING"));
        // Lặp lại bằng event khác thì vẫn chỉ một lệnh hoàn.
        saga.paid(booking, booking, AMOUNT);

        List<JsonNode> commands = outbox(Topics.PAYMENT_COMMANDS, booking, "RefundRequested");
        assertThat(commands).hasSize(1);
        JsonNode command = commands.getFirst();
        assertThat(command.path("amount").asLong()).isEqualTo(AMOUNT);
        assertThat(command.path("paymentId").asLong()).isEqualTo(booking);
        assertThat(getBooking(client, booking).<String>json("$.status")).isEqualTo("CANCELLED");
        // Phòng đang thuộc về khách sau, không bị đụng tới.
        assertThat(heldNights(room)).isEqualTo(2);
        assertThat(bookedNights(room)).isZero();
        assertThat(jdbc.sql("SELECT status FROM booking WHERE id = ?").param(next).query(String.class).single()).isEqualTo("PENDING");

        String refunded = event("RefundCompleted",
                Map.of("bookingId", booking, "refundId", command.path("refundId").asString(), "paymentId", booking, "amount", AMOUNT));
        kafka.send(Topics.PAYMENT, Long.toString(booking), refunded);
        kafka.send(Topics.PAYMENT, Long.toString(booking), refunded);
        awaitStatus(booking, "REFUNDED");
        assertThat(getBooking(client, booking).<List<String>>json("$.statusHistory[*].status"))
                .containsExactly("PENDING", "CANCELLED", "REFUNDED");
        assertThat(step(booking)).isEqualTo("DONE");
    }

    @Test
    void moneyArrivingWithinGraceStillKeepsTheRoom() {
        long room = openRoomType(1);
        long booking = book(client, room, DAY, DAY.plusDays(1)).id();
        jdbc.sql("UPDATE booking SET expires_at = now() - interval '1 minute' WHERE id = ?").param(booking).update();

        expiryJob.releaseExpired();
        saga.paid(booking, booking, AMOUNT);

        assertThat(getBooking(client, booking).<String>json("$.status")).isEqualTo("CONFIRMED");
        assertThat(bookedNights(room)).isEqualTo(1);
    }

    /** Tiền về đúng lúc khách hủy hoặc hết hạn: hoặc có phòng, hoặc có lệnh hoàn, không bao giờ cả hai hay không gì cả. */
    @Test
    void paymentRacingWithCancelAndExpiryNeverLosesMoney() throws Exception {
        long room = openRoomType(1);
        Random random = new Random(11);
        int confirmed = 0;
        for (int i = 0; i < 40; i++) {
            long booking = book(client, room, DAY, DAY.plusDays(2)).id();
            jdbc.sql("UPDATE booking SET expires_at = now() - interval '3 minutes' WHERE id = ?").param(booking).update();
            long payDelay = random.nextLong(6_000_000);
            long expiryDelay = random.nextLong(6_000_000);

            race(4, List.of(
                    () -> pay(booking, payDelay),
                    () -> pay(booking, payDelay),
                    () -> cancel(client, booking).status(),
                    () -> {
                        LockSupport.parkNanos(expiryDelay);
                        expiryJob.releaseExpired();
                        return 0;
                    }));

            boolean won = getBooking(client, booking).<String>json("$.status").equals("CONFIRMED");
            assertThat(outbox(Topics.PAYMENT_COMMANDS, booking, "RefundRequested")).hasSize(won ? 0 : 1);
            assertThat(heldNights(room)).isZero();
            assertThat(bookedNights(room)).isEqualTo(won ? 2 : 0);
            confirmed += won ? 1 : 0;
            // Trả phòng cho vòng sau.
            jdbc.sql("UPDATE room_inventory SET booked = 0 WHERE room_type_id = ?").param(room).update();
        }
        assertThat(confirmed).as("cả hai bên phải từng thắng thì cuộc đua mới có ý nghĩa").isBetween(1, 39);
    }

    private int pay(long booking, long delayNanos) {
        LockSupport.parkNanos(delayNanos);
        saga.paid(booking, booking, AMOUNT);
        return 0;
    }

    private static Map<String, Object> paid(long booking) {
        // paymentId trùng bookingId cho gọn.
        return Map.of("paymentId", booking, "bookingId", booking, "amount", AMOUNT, "method", "SIMULATOR",
                "paidAt", Instant.now().toString());
    }

    private String event(String type, Map<String, Object> payload) {
        return json.writeValueAsString(
                new EventEnvelope(UUID.randomUUID(), type, 1, Instant.now(), json.valueToTree(payload)));
    }

    private void awaitStatus(long booking, String status) {
        await().atMost(Duration.ofSeconds(20))
                .until(() -> getBooking(client, booking).<String>json("$.status").equals(status));
    }

    /** Gửi một event cho booking khác cùng key: khi nó xong thì mọi event trước đó trong partition đã xong. */
    private void awaitProcessed(long key) {
        long marker = book(client, openRoomType(1), DAY, DAY.plusDays(1)).id();
        kafka.send(Topics.PAYMENT, Long.toString(key), event("PaymentCompleted", paid(marker)));
        awaitStatus(marker, "CONFIRMED");
    }

    private List<JsonNode> outbox(String topic, long key, String type) {
        return jdbc.sql("SELECT body FROM outbox WHERE topic = ? AND message_key = ? AND event_type = ?")
                .params(topic, Long.toString(key), type)
                .query(String.class)
                .list()
                .stream()
                .map(body -> json.readTree(body).path("payload"))
                .toList();
    }

    private String step(long booking) {
        return jdbc.sql("SELECT step FROM saga_instance WHERE booking_id = ?").param(booking).query(String.class).single();
    }
}
