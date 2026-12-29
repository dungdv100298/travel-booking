package vn.travelbook.payment.job;

import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.travelbook.payment.service.RefundService;

@Component
class RefundJob {

    private final RefundService refunds;

    RefundJob(RefundService refunds, MeterRegistry metrics, JdbcClient jdbc) {
        this.refunds = refunds;
        // Từ 1 trở lên là có khoản tiền của khách đang chờ staff.
        metrics.gauge("payment.refund.manual.review", jdbc, client -> client.sql(
                        "SELECT count(*) FROM refund WHERE status = 'MANUAL_REVIEW'")
                .query(Long.class)
                .single());
    }

    @Scheduled(fixedDelayString = "${travelbook.payment.refund-interval}")
    void run() {
        refunds.processDue();
    }
}
