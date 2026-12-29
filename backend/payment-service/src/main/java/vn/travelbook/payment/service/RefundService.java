package vn.travelbook.payment.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.travelbook.payment.event.PaymentEvents;
import vn.travelbook.payment.gateway.PaymentGateway;
import vn.travelbook.payment.gateway.PaymentGateway.RefundOrder;
import vn.travelbook.payment.gateway.PaymentGateway.RefundResult;
import vn.travelbook.payment.gateway.PaymentGateways;
import vn.travelbook.payment.model.RefundReason;
import vn.travelbook.payment.repository.PaymentRepository;
import vn.travelbook.payment.repository.PaymentRepository.Attempt;
import vn.travelbook.payment.repository.PaymentRepository.Payment;
import vn.travelbook.payment.repository.RefundRepository;
import vn.travelbook.payment.repository.RefundRepository.Refund;

/** Nguyên tắc: thà để staff xử lý còn hơn hoàn hai lần. Chỉ gửi lại khi cổng trả lời chắc chắn là chưa hoàn. */
@Service
public class RefundService {

    private static final Logger log = LoggerFactory.getLogger(RefundService.class);
    private static final int MAX_TRIES = 5;
    private static final Duration FIRST_RETRY = Duration.ofSeconds(30);
    /** Dài hơn nhiều so với timeout khi gọi cổng thanh toán. */
    private static final Duration ABANDONED = Duration.ofMinutes(5);

    private final PaymentRepository payments;
    private final RefundRepository refunds;
    private final PaymentGateways gateways;
    private final PaymentEvents events;
    private final TransactionTemplate tx;
    private final Clock clock;

    RefundService(
            PaymentRepository payments,
            RefundRepository refunds,
            PaymentGateways gateways,
            PaymentEvents events,
            TransactionTemplate tx,
            Clock clock) {
        this.payments = payments;
        this.refunds = refunds;
        this.gateways = gateways;
        this.events = events;
        this.tx = tx;
        this.clock = clock;
    }

    /** Ghi yêu cầu của saga. Gửi lặp cùng {@code refundId} thì không làm gì. */
    @Transactional
    public void request(UUID refundId, Long paymentId, long amount, RefundReason reason) {
        Payment payment = payments.lock(paymentId);
        if (payment.paidAttemptId() == null) {
            throw new IllegalStateException("Yêu cầu hoàn payment chưa thu tiền: " + paymentId);
        }
        if (refunds.add(refundId, payment.paidAttemptId(), amount, reason, clock.instant())
                && refunds.total(payment.paidAttemptId()) > payment.amount()) {
            throw new IllegalStateException("Tổng hoàn vượt số đã thu của payment " + paymentId);
        }
    }

    public void processDue() {
        List<UUID> abandoned = refunds.reviewAbandoned(ABANDONED, clock.instant());
        if (!abandoned.isEmpty()) {
            log.error("Cần staff kiểm tra các khoản hoàn bị dừng giữa chừng: {}", abandoned);
        }
        Optional<Refund> due = refunds.claim(clock.instant());
        while (due.isPresent()) {
            process(due.get());
            due = refunds.claim(clock.instant());
        }
    }

    /** Gọi cổng ngoài transaction: kết nối database không bị giữ trong lúc chờ mạng. */
    private void process(Refund refund) {
        Attempt attempt = payments.attempt(refund.attemptId());
        RefundResult result = send(refund, attempt);
        Instant now = clock.instant();
        switch (result) {
            case SUCCEEDED -> tx.executeWithoutResult(status -> succeed(refund, attempt, now));
            case REJECTED -> {
                if (refund.tries() < MAX_TRIES) {
                    Duration wait = FIRST_RETRY.multipliedBy(1L << (refund.tries() - 1));
                    refunds.retryLater(refund.id(), "Cổng thanh toán từ chối", now.plus(wait), now);
                } else {
                    review(refund, "Cổng thanh toán từ chối " + MAX_TRIES + " lần", now);
                }
            }
            case UNKNOWN -> review(refund, "Không rõ cổng thanh toán đã hoàn chưa", now);
        }
    }

    private RefundResult send(Refund refund, Attempt attempt) {
        try {
            PaymentGateway gateway = gateways.find(attempt.method()).orElse(null);
            if (gateway == null) {
                // Chưa gọi đi đâu cả nên chắc chắn là chưa hoàn.
                log.error("Cổng {} đang tắt, chưa hoàn được khoản {}", attempt.method(), refund.id());
                return RefundResult.REJECTED;
            }
            return gateway.refund(
                    new RefundOrder(refund.id(), attempt.txnRef(), attempt.gatewayTxnId(), refund.amount()));
        } catch (RuntimeException e) {
            log.error("Gọi hoàn tiền {} bị lỗi", refund.id(), e);
            return RefundResult.UNKNOWN;
        }
    }

    private void succeed(Refund refund, Attempt attempt, Instant now) {
        Payment payment = payments.lock(attempt.paymentId());
        // Hoàn lần trả thừa không đổi gì ở booking, nên chỉ báo khoản do saga yêu cầu.
        if (refunds.succeed(refund.id(), now) && refund.reason() != RefundReason.DUPLICATE_PAYMENT) {
            payments.addRefunded(payment.id(), refund.amount(), now);
            events.refunded(payment, refund.id(), refund.amount());
        }
    }

    private void review(Refund refund, String error, Instant now) {
        refunds.needReview(refund.id(), error, now);
        log.error("Khoản hoàn {} cần staff xử lý: {}", refund.id(), error);
    }
}
