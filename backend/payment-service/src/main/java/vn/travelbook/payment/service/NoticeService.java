package vn.travelbook.payment.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.payment.event.PaymentEvents;
import vn.travelbook.payment.gateway.PaymentGateway;
import vn.travelbook.payment.gateway.PaymentGateway.Notice;
import vn.travelbook.payment.model.PaymentStatus;
import vn.travelbook.payment.model.RefundReason;
import vn.travelbook.payment.repository.PaymentRepository;
import vn.travelbook.payment.repository.PaymentRepository.Attempt;
import vn.travelbook.payment.repository.PaymentRepository.Payment;
import vn.travelbook.payment.repository.RefundRepository;

/** Ghi nhận kết quả do cổng thanh toán báo. Đây là nơi duy nhất chuyển payment sang đã thu tiền. */
@Service
public class NoticeService {

    private static final Logger log = LoggerFactory.getLogger(NoticeService.class);

    public enum Outcome {
        RECORDED,
        ORDER_NOT_FOUND,
        ALREADY_RECORDED,
        WRONG_AMOUNT,
        BAD_SIGNATURE
    }

    private final PaymentRepository payments;
    private final RefundRepository refunds;
    private final PaymentEvents events;
    private final Clock clock;
    private final Counter wrongAmount;

    NoticeService(
            PaymentRepository payments,
            RefundRepository refunds,
            PaymentEvents events,
            Clock clock,
            MeterRegistry metrics) {
        this.payments = payments;
        this.refunds = refunds;
        this.events = events;
        this.clock = clock;
        this.wrongAmount = metrics.counter("payment.notice.wrong.amount");
    }

    @Transactional
    public Outcome record(PaymentGateway gateway, Map<String, String> params) {
        // API này công khai: chưa đúng chữ ký thì không ghi gì vào database.
        Optional<Notice> verified = gateway.verify(params);
        if (verified.isEmpty()) {
            log.warn("Thông báo thanh toán {} sai chữ ký", gateway.method());
            return Outcome.BAD_SIGNATURE;
        }
        Notice notice = verified.get();
        Instant now = clock.instant();
        Outcome outcome = apply(gateway.method(), notice, now);
        Map<String, String> logged = new LinkedHashMap<>(params);
        logged.remove(gateway.signatureParam());
        payments.logMessage(gateway.method(), notice.txnRef(), logged, outcome.name(), now);
        return outcome;
    }

    private Outcome apply(String method, Notice notice, Instant now) {
        Attempt attempt = payments.findAttempt(method, notice.txnRef()).orElse(null);
        if (attempt == null) {
            log.error("Cổng {} báo mã đơn không có trong hệ thống: {}", method, notice.txnRef());
            return Outcome.ORDER_NOT_FOUND;
        }
        Payment payment = payments.lock(attempt.paymentId());
        if (notice.amount() != payment.amount()) {
            wrongAmount.increment();
            log.error("Sai số tiền ở lần trả {}: nhận {}, cần {}", attempt.id(), notice.amount(), payment.amount());
            return Outcome.WRONG_AMOUNT;
        }
        if (!notice.succeeded()) {
            return payments.markFailed(attempt.id(), notice.failureReason(), now)
                    ? Outcome.RECORDED
                    : Outcome.ALREADY_RECORDED;
        }
        if (!payments.markSucceeded(attempt.id(), notice.gatewayTxnId(), now)) {
            return Outcome.ALREADY_RECORDED;
        }
        if (payment.status() == PaymentStatus.PENDING) {
            payments.complete(payment.id(), attempt.id(), now);
            events.completed(payment, method, now);
        } else {
            log.info("Booking {} được trả hai lần, hoàn lần trả {}", payment.bookingId(), attempt.id());
            refunds.add(UUID.randomUUID(), attempt.id(), payment.amount(), RefundReason.DUPLICATE_PAYMENT, now);
        }
        return Outcome.RECORDED;
    }
}
