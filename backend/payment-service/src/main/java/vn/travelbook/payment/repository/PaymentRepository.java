package vn.travelbook.payment.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.payment.model.AttemptStatus;
import vn.travelbook.payment.model.PaymentStatus;

/** Thứ tự khóa luôn là payment trước, rồi mới tới attempt và refund. */
@Repository
public class PaymentRepository {

    public record Payment(
            Long id,
            Long bookingId,
            UUID clientId,
            long amount,
            PaymentStatus status,
            Long paidAttemptId,
            long refundedAmount) {}

    public record Attempt(
            Long id,
            Long paymentId,
            String method,
            String txnRef,
            String gatewayTxnId,
            AttemptStatus status,
            String failureReason,
            Instant expiresAt,
            Instant createdAt) {}

    private static final String PAYMENT = "SELECT id, booking_id, client_id, amount, status, paid_attempt_id, refunded_amount FROM payment ";
    private static final String ATTEMPT = """
            SELECT id, payment_id, method, txn_ref, gateway_txn_id, status, failure_reason, expires_at, created_at
              FROM payment_attempt
            """;

    private final JdbcClient jdbc;
    private final JsonMapper json;

    PaymentRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Tạo payment nếu booking chưa có, rồi khóa. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Payment openAndLock(Long bookingId, UUID clientId, long amount, Instant now) {
        jdbc.sql("""
                INSERT INTO payment (booking_id, client_id, amount, created_at, updated_at)
                VALUES (:bookingId, :clientId, :amount, :now, :now)
                ON CONFLICT (booking_id) DO NOTHING
                """)
                .param("bookingId", bookingId)
                .param("clientId", clientId)
                .param("amount", amount)
                .param("now", Timestamp.from(now))
                .update();
        return jdbc.sql(PAYMENT + "WHERE booking_id = ? FOR UPDATE").param(bookingId).query(Payment.class).single();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Payment lock(Long paymentId) {
        return jdbc.sql(PAYMENT + "WHERE id = ? FOR UPDATE").param(paymentId).query(Payment.class).single();
    }

    public Optional<Payment> findByBooking(Long bookingId, UUID clientId) {
        return jdbc.sql(PAYMENT + "WHERE booking_id = ? AND client_id = ?")
                .params(bookingId, clientId)
                .query(Payment.class)
                .optional();
    }

    public Optional<Attempt> findAttempt(Long paymentId, String idempotencyKey) {
        return jdbc.sql(ATTEMPT + "WHERE payment_id = ? AND idempotency_key = ?")
                .params(paymentId, idempotencyKey)
                .query(Attempt.class)
                .optional();
    }

    public Optional<Attempt> findAttempt(String method, String txnRef) {
        return jdbc.sql(ATTEMPT + "WHERE method = ? AND txn_ref = ?").params(method, txnRef).query(Attempt.class).optional();
    }

    public Attempt attempt(Long attemptId) {
        return jdbc.sql(ATTEMPT + "WHERE id = ?").param(attemptId).query(Attempt.class).single();
    }

    /** Lần trả đã thu tiền nếu có, không thì lần mới nhất. */
    public Attempt lastAttempt(Long paymentId) {
        return jdbc.sql(ATTEMPT + "WHERE payment_id = ? ORDER BY (status = 'SUCCEEDED') DESC, id DESC LIMIT 1")
                .param(paymentId)
                .query(Attempt.class)
                .single();
    }

    public Attempt addAttempt(
            Long paymentId, String idempotencyKey, String method, String txnRef, Instant expiresAt, Instant now) {
        Long id = jdbc.sql("""
                INSERT INTO payment_attempt (payment_id, idempotency_key, method, txn_ref, expires_at, created_at, updated_at)
                VALUES (:paymentId, :key, :method, :txnRef, :expiresAt, :now, :now)
                RETURNING id
                """)
                .param("paymentId", paymentId)
                .param("key", idempotencyKey)
                .param("method", method)
                .param("txnRef", txnRef)
                .param("expiresAt", Timestamp.from(expiresAt))
                .param("now", Timestamp.from(now))
                .query(Long.class)
                .single();
        return attempt(id);
    }

    /** Tiền đã thu luôn thắng: lần trả từng báo thất bại vẫn chuyển được sang thành công. */
    public boolean markSucceeded(Long attemptId, String gatewayTxnId, Instant now) {
        return jdbc.sql("""
                UPDATE payment_attempt
                   SET status = 'SUCCEEDED', gateway_txn_id = :txn, failure_reason = NULL, updated_at = :now
                 WHERE id = :id AND status <> 'SUCCEEDED'
                """)
                        .param("id", attemptId)
                        .param("txn", gatewayTxnId)
                        .param("now", Timestamp.from(now))
                        .update()
                == 1;
    }

    public boolean markFailed(Long attemptId, String reason, Instant now) {
        return jdbc.sql("""
                UPDATE payment_attempt SET status = 'FAILED', failure_reason = :reason, updated_at = :now
                 WHERE id = :id AND status = 'PENDING'
                """)
                        .param("id", attemptId)
                        .param("reason", reason)
                        .param("now", Timestamp.from(now))
                        .update()
                == 1;
    }

    public void complete(Long paymentId, Long attemptId, Instant now) {
        jdbc.sql("""
                UPDATE payment SET status = 'COMPLETED', paid_attempt_id = :attemptId, updated_at = :now
                 WHERE id = :id
                """)
                .param("id", paymentId)
                .param("attemptId", attemptId)
                .param("now", Timestamp.from(now))
                .update();
    }

    public void addRefunded(Long paymentId, long amount, Instant now) {
        jdbc.sql("""
                UPDATE payment
                   SET refunded_amount = refunded_amount + :amount, updated_at = :now,
                       status = CASE WHEN refunded_amount + :amount = amount THEN 'REFUNDED' ELSE 'PARTIALLY_REFUNDED' END
                 WHERE id = :id
                """)
                .param("id", paymentId)
                .param("amount", amount)
                .param("now", Timestamp.from(now))
                .update();
    }

    public void logMessage(String method, String txnRef, Map<String, String> params, String result, Instant now) {
        jdbc.sql("""
                INSERT INTO gateway_message (method, txn_ref, params, result, received_at)
                VALUES (?, ?, CAST(? AS jsonb), ?, ?)
                """)
                .params(List.of(method, txnRef, json.writeValueAsString(params), result, Timestamp.from(now)))
                .update();
    }
}
