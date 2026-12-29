package vn.travelbook.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.core.KafkaTemplate;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.Topics;
import vn.travelbook.payment.gateway.PaymentGateway.RefundResult;

class RefundTest extends IntegrationTest {

    @Autowired
    KafkaTemplate<String, String> kafka;

    @Autowired
    JsonMapper json;

    @Test
    void secondPaymentIsRefundedWithoutTouchingTheFirst() {
        long booking = pendingBooking();
        String firstTab = startAttempt(booking);
        String secondTab = startAttempt(booking);

        assertThat(notifyPaid(firstTab)).isEqualTo("00");
        assertThat(notifyPaid(secondTab)).isEqualTo("00");
        assertThat(notifyPaid(secondTab)).isEqualTo("02");
        refundService.processDue();

        verify(gateway, times(1)).refund(argThat(order -> order.txnRef().equals(secondTab) && order.amount() == AMOUNT));
        assertThat(getPayment(client, booking)).satisfies(p -> {
            assertThat(p.<String>json("$.status")).isEqualTo("COMPLETED");
            assertThat(p.<Integer>json("$.refunds.length()")).isEqualTo(1);
            assertThat(p.<String>json("$.refunds[0].status")).isEqualTo("SUCCEEDED");
            assertThat(p.<String>json("$.refunds[0].reason")).isEqualTo("DUPLICATE_PAYMENT");
        });
        assertThat(events(booking, "PaymentCompleted")).isEqualTo(1);
        assertThat(events(booking, "RefundCompleted")).isZero();
    }

    @Test
    void repeatedRefundCommandRefundsOnce() {
        long booking = paidBooking();
        UUID refundId = UUID.randomUUID();

        requestRefund(booking, refundId, AMOUNT);
        requestRefund(booking, refundId, AMOUNT);
        // Lệnh khác mã nhưng vượt số đã thu thì bị từ chối.
        requestRefund(booking, UUID.randomUUID(), 1);
        awaitDeadLetter(booking);
        refundService.processDue();
        refundService.processDue();

        verify(gateway, times(1)).refund(argThat(order -> order.refundId().equals(refundId)));
        assertThat(getPayment(client, booking)).satisfies(p -> {
            assertThat(p.<String>json("$.status")).isEqualTo("REFUNDED");
            assertThat(p.<Integer>json("$.refunds.length()")).isEqualTo(1);
        });
        assertThat(events(booking, "RefundCompleted")).isEqualTo(1);
    }

    @Test
    void rejectedRefundIsRetriedThenHandedToStaff() {
        UUID refundId = pendingRefund();
        doReturn(RefundResult.REJECTED).when(gateway).refund(any());

        for (int i = 1; i <= 5; i++) {
            refundService.processDue();
            assertThat(status(refundId)).isEqualTo(i < 5 ? "PENDING" : "MANUAL_REVIEW");
            // Chưa tới giờ gửi lại thì không gửi.
            refundService.processDue();
            verify(gateway, times(i)).refund(argThat(order -> order.refundId().equals(refundId)));
            jdbc.sql("UPDATE refund SET next_try_at = now() - interval '1 second' WHERE id = ?").param(refundId).update();
        }
        refundService.processDue();
        verify(gateway, times(5)).refund(argThat(order -> order.refundId().equals(refundId)));
    }

    @Test
    void unknownResultIsNeverSentAgain() {
        UUID timedOut = pendingRefund();
        doThrow(new IllegalStateException("timeout")).when(gateway).refund(any());
        refundService.processDue();
        refundService.processDue();

        assertThat(status(timedOut)).isEqualTo("MANUAL_REVIEW");
        verify(gateway, times(1)).refund(argThat(order -> order.refundId().equals(timedOut)));
    }

    @Test
    void refundInterruptedByCrashGoesToStaff() {
        UUID refundId = pendingRefund();
        jdbc.sql("UPDATE refund SET status = 'PROCESSING', updated_at = now() - interval '10 minutes' WHERE id = ?")
                .param(refundId).update();

        refundService.processDue();

        assertThat(status(refundId)).isEqualTo("MANUAL_REVIEW");
        verify(gateway, times(0)).refund(argThat(order -> order.refundId().equals(refundId)));
    }

    private long paidBooking() {
        long booking = pendingBooking();
        assertThat(notifyPaid(startAttempt(booking))).isEqualTo("00");
        return booking;
    }

    private UUID pendingRefund() {
        long booking = paidBooking();
        UUID refundId = UUID.randomUUID();
        requestRefund(booking, refundId, AMOUNT);
        await().atMost(Duration.ofSeconds(20)).until(() -> jdbc.sql("SELECT count(*) FROM refund WHERE id = ?")
                .param(refundId).query(Long.class).single() == 1);
        return refundId;
    }

    private void requestRefund(long booking, UUID refundId, long amount) {
        Long paymentId = jdbc.sql("SELECT id FROM payment WHERE booking_id = ?").param(booking).query(Long.class).single();
        Map<String, Object> payload = Map.of(
                "refundId", refundId, "paymentId", paymentId, "bookingId", booking, "amount", amount, "reason", "LATE_PAYMENT");
        kafka.send(Topics.PAYMENT_COMMANDS, Long.toString(booking), json.writeValueAsString(new EventEnvelope(
                UUID.randomUUID(), "RefundRequested", 1, Instant.now(), json.valueToTree(payload))));
    }

    /** Lệnh lỗi được thử lại 1 + 2 + 4 + 8 giây rồi mới vào dead letter topic. */
    private void awaitDeadLetter(long booking) {
        try (var consumer = new org.apache.kafka.clients.consumer.KafkaConsumer<>(
                Map.<String, Object>of("bootstrap.servers", KAFKA.getBootstrapServers(),
                        "group.id", UUID.randomUUID().toString(), "auto.offset.reset", "earliest"),
                new org.apache.kafka.common.serialization.StringDeserializer(),
                new org.apache.kafka.common.serialization.StringDeserializer())) {
            consumer.subscribe(java.util.List.of(Topics.PAYMENT_COMMANDS + Topics.DLT_SUFFIX));
            await().atMost(Duration.ofSeconds(40)).until(() -> {
                boolean[] found = {false};
                consumer.poll(Duration.ofMillis(200)).forEach(r -> found[0] |= r.key().equals(Long.toString(booking)));
                return found[0];
            });
        }
    }

    private String status(UUID refundId) {
        return jdbc.sql("SELECT status FROM refund WHERE id = ?").param(refundId).query(String.class).single();
    }
}
