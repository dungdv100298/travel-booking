package vn.travelbook.booking.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Luôn ghi trong transaction đổi trạng thái booking, nên hai bảng không lệch nhau. */
@Repository
@Transactional(propagation = Propagation.MANDATORY)
public class SagaRepository {

    private final JdbcClient jdbc;

    SagaRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void start(Long bookingId, Instant now) {
        jdbc.sql("INSERT INTO saga_instance (booking_id, step, updated_at) VALUES (?, 'AWAITING_PAYMENT', ?)")
                .params(bookingId, Timestamp.from(now))
                .update();
    }

    public void finish(Long bookingId, Instant now) {
        jdbc.sql("UPDATE saga_instance SET step = 'DONE', updated_at = ? WHERE booking_id = ?")
                .params(Timestamp.from(now), bookingId)
                .update();
    }

    public void paid(Long bookingId, Long paymentId, Instant now) {
        jdbc.sql("UPDATE saga_instance SET step = 'DONE', payment_id = ?, updated_at = ? WHERE booking_id = ?")
                .params(paymentId, Timestamp.from(now), bookingId)
                .update();
    }

    /** Trả về false nếu payment này đã được ghi nhận: đã xác nhận booking, hoặc đã yêu cầu hoàn. */
    public boolean startRefund(Long bookingId, Long paymentId, UUID refundId, long amount, Instant now) {
        return jdbc.sql("""
                UPDATE saga_instance
                   SET step = 'REFUNDING', payment_id = :paymentId, refund_id = :refundId, refund_amount = :amount,
                       updated_at = :now
                 WHERE booking_id = :bookingId AND payment_id IS NULL
                """)
                        .param("bookingId", bookingId)
                        .param("paymentId", paymentId)
                        .param("refundId", refundId)
                        .param("amount", amount)
                        .param("now", Timestamp.from(now))
                        .update()
                == 1;
    }

    /** Trả về false nếu không phải khoản hoàn đang chờ. */
    public boolean refunded(Long bookingId, UUID refundId, Instant now) {
        return jdbc.sql("""
                UPDATE saga_instance SET step = 'DONE', updated_at = ?
                 WHERE booking_id = ? AND refund_id = ? AND step = 'REFUNDING'
                """)
                        .params(Timestamp.from(now), bookingId, refundId)
                        .update()
                == 1;
    }
}
