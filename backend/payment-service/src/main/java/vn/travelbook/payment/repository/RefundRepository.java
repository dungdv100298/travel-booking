package vn.travelbook.payment.repository;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import vn.travelbook.payment.model.RefundReason;

@Repository
public class RefundRepository {

    public record Refund(UUID id, Long attemptId, long amount, RefundReason reason, int tries) {}

    public record RefundView(long amount, String status, RefundReason reason, Instant createdAt) {}

    private final JdbcClient jdbc;

    RefundRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Trả về false nếu mã hoàn tiền này đã có. */
    public boolean add(UUID id, Long attemptId, long amount, RefundReason reason, Instant now) {
        return jdbc.sql("""
                INSERT INTO refund (id, attempt_id, amount, reason, next_try_at, created_at, updated_at)
                VALUES (:id, :attemptId, :amount, :reason, :now, :now, :now)
                ON CONFLICT (id) DO NOTHING
                """)
                        .param("id", id)
                        .param("attemptId", attemptId)
                        .param("amount", amount)
                        .param("reason", reason.name())
                        .param("now", Timestamp.from(now))
                        .update()
                == 1;
    }

    /** Tổng đã hoàn và đang chờ hoàn của một lần trả. */
    public long total(Long attemptId) {
        return jdbc.sql("SELECT coalesce(sum(amount), 0) FROM refund WHERE attempt_id = ?")
                .param(attemptId)
                .query(Long.class)
                .single();
    }

    /** Nhận một khoản đến hạn. Nhiều instance cùng chạy thì mỗi khoản chỉ một bên nhận được. */
    public Optional<Refund> claim(Instant now) {
        return jdbc.sql("""
                UPDATE refund SET status = 'PROCESSING', tries = tries + 1, updated_at = :now
                 WHERE id = (SELECT id FROM refund WHERE status = 'PENDING' AND next_try_at <= :now
                              ORDER BY next_try_at LIMIT 1 FOR UPDATE SKIP LOCKED)
                RETURNING id, attempt_id, amount, reason, tries
                """)
                .param("now", Timestamp.from(now))
                .query(Refund.class)
                .optional();
    }

    public boolean succeed(UUID id, Instant now) {
        return jdbc.sql("UPDATE refund SET status = 'SUCCEEDED', last_error = NULL, updated_at = ? WHERE id = ? AND status = 'PROCESSING'")
                        .params(Timestamp.from(now), id)
                        .update()
                == 1;
    }

    public void retryLater(UUID id, String error, Instant nextTryAt, Instant now) {
        jdbc.sql("""
                UPDATE refund SET status = 'PENDING', last_error = :error, next_try_at = :next, updated_at = :now
                 WHERE id = :id AND status = 'PROCESSING'
                """)
                .param("id", id)
                .param("error", error)
                .param("next", Timestamp.from(nextTryAt))
                .param("now", Timestamp.from(now))
                .update();
    }

    public void needReview(UUID id, String error, Instant now) {
        jdbc.sql("UPDATE refund SET status = 'MANUAL_REVIEW', last_error = ?, updated_at = ? WHERE id = ? AND status = 'PROCESSING'")
                .params(error, Timestamp.from(now), id)
                .update();
    }

    /** Service chết giữa lúc gọi cổng thanh toán: không biết đã hoàn chưa nên không tự gửi lại. */
    public List<UUID> reviewAbandoned(Duration age, Instant now) {
        return jdbc.sql("""
                UPDATE refund SET status = 'MANUAL_REVIEW', last_error = 'Dừng giữa lúc gọi cổng thanh toán', updated_at = :now
                 WHERE status = 'PROCESSING' AND updated_at < :before
                RETURNING id
                """)
                .param("now", Timestamp.from(now))
                .param("before", Timestamp.from(now.minus(age)))
                .query(UUID.class)
                .list();
    }

    public List<RefundView> list(Long paymentId) {
        return jdbc.sql("""
                SELECT r.amount, CASE WHEN r.status = 'SUCCEEDED' THEN 'SUCCEEDED' ELSE 'PROCESSING' END AS status,
                       r.reason, r.created_at
                  FROM refund r JOIN payment_attempt a ON a.id = r.attempt_id
                 WHERE a.payment_id = ? ORDER BY r.created_at
                """)
                .param(paymentId)
                .query(RefundView.class)
                .list();
    }
}
