package vn.travelbook.booking.job;

import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.travelbook.booking.dto.BookingViews.Actor;
import vn.travelbook.booking.repository.BookingRepository;
import vn.travelbook.booking.service.BookingCancellation;

/** Nhả phòng của booking PENDING quá hạn. Nhiều instance cùng chạy vẫn đúng nhờ UPDATE có điều kiện. */
@Component
public class HoldExpiryJob {

    private static final Logger log = LoggerFactory.getLogger(HoldExpiryJob.class);
    private static final int BATCH = 200;
    static final String REASON = "Hết thời gian giữ chỗ";

    private final BookingRepository bookings;
    private final BookingCancellation cancellation;
    private final Clock clock;

    HoldExpiryJob(
            BookingRepository bookings,
            BookingCancellation cancellation,
            Clock clock,
            MeterRegistry metrics,
            JdbcClient jdbc) {
        this.bookings = bookings;
        this.cancellation = cancellation;
        this.clock = clock;
        metrics.gauge("booking.pending.overdue", jdbc, client -> client.sql("""
                        SELECT count(*) FROM booking
                         WHERE status = 'PENDING' AND expires_at < now() - interval '2 minutes'
                        """).query(Long.class).single());
    }

    @Scheduled(fixedDelayString = "${travelbook.booking.expiry-interval}")
    public void releaseExpired() {
        List<Long> expired;
        do {
            expired = bookings.findExpired(clock.instant(), BATCH);
            int released = 0;
            for (Long bookingId : expired) {
                try {
                    if (cancellation.cancel(bookingId, Actor.SYSTEM, REASON)) {
                        released++;
                    }
                } catch (RuntimeException e) {
                    // Một booking lỗi không được chặn các booking còn lại; lượt sau thử lại.
                    log.error("Không nhả được phòng của booking {}", bookingId, e);
                }
            }
            if (released > 0) {
                log.info("Đã nhả phòng của {} booking hết hạn", released);
            }
            if (released == 0) {
                return;
            }
        } while (expired.size() == BATCH);
    }
}
