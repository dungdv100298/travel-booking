package vn.travelbook.payment.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.travelbook.common.web.ApiException;
import vn.travelbook.payment.dto.CreatePaymentRequest;
import vn.travelbook.payment.dto.PaymentViews.AttemptView;
import vn.travelbook.payment.dto.PaymentViews.PaymentRedirect;
import vn.travelbook.payment.dto.PaymentViews.PaymentView;
import vn.travelbook.payment.gateway.PaymentGateway;
import vn.travelbook.payment.gateway.PaymentGateways;
import vn.travelbook.payment.model.PaymentStatus;
import vn.travelbook.payment.repository.PaymentRepository;
import vn.travelbook.payment.repository.PaymentRepository.Attempt;
import vn.travelbook.payment.repository.PaymentRepository.Payment;
import vn.travelbook.payment.repository.RefundRepository;
import vn.travelbook.payment.service.BookingClient.BookingInfo;

/** Phần khách gọi: tạo lần trả và xem kết quả. */
@Service
@PreAuthorize("hasAuthority('booking:create')")
public class PaymentService {

    private final BookingClient bookings;
    private final PaymentGateways gateways;
    private final PaymentRepository payments;
    private final RefundRepository refunds;
    private final TransactionTemplate tx;
    private final Clock clock;
    private final Duration minRemainingHold;
    private final String webOrigin;

    PaymentService(
            BookingClient bookings,
            PaymentGateways gateways,
            PaymentRepository payments,
            RefundRepository refunds,
            TransactionTemplate tx,
            Clock clock,
            @Value("${travelbook.payment.min-remaining-hold}") Duration minRemainingHold,
            @Value("${travelbook.web.origin}") String webOrigin) {
        this.bookings = bookings;
        this.gateways = gateways;
        this.payments = payments;
        this.refunds = refunds;
        this.tx = tx;
        this.clock = clock;
        this.minRemainingHold = minRemainingHold;
        this.webOrigin = webOrigin;
    }

    public PaymentRedirect create(UUID clientId, String accessToken, String idempotencyKey, CreatePaymentRequest request) {
        PaymentGateway gateway = gateways.find(request.method())
                .orElseThrow(() -> ApiException.unprocessable(
                        "PAYMENT_METHOD_UNAVAILABLE", "Phương thức thanh toán này chưa được hỗ trợ"));
        // Gọi service khác trước khi mở transaction, để không giữ khóa trong lúc chờ mạng.
        BookingInfo booking = bookings.get(request.bookingId(), accessToken);
        Instant now = clock.instant();
        requirePayable(booking, now);

        Attempt attempt = tx.execute(status -> {
            Payment payment = payments.openAndLock(booking.id(), clientId, booking.totalAmount(), now);
            if (payment.status() != PaymentStatus.PENDING) {
                // Đã thu tiền nhưng booking-service chưa kịp nhận event.
                throw alreadyPaid();
            }
            return payments.findAttempt(payment.id(), idempotencyKey)
                    .orElseGet(() -> payments.addAttempt(
                            payment.id(), idempotencyKey, gateway.method(), newTxnRef(), booking.expiresAt(), now));
        });
        String redirectUrl = gateway.redirectUrl(new PaymentGateway.Order(
                attempt.txnRef(),
                booking.totalAmount(),
                "Dat phong " + booking.code(),
                attempt.expiresAt(),
                webOrigin + "/checkout/" + booking.id() + "?payment=return"));
        return new PaymentRedirect(attempt.paymentId(), redirectUrl, attempt.expiresAt());
    }

    private void requirePayable(BookingInfo booking, Instant now) {
        switch (booking.status()) {
            case "PENDING" -> { /* Kiểm tra tiếp bên dưới. */ }
            case "CANCELLED", "REFUNDED" -> throw notPayable("Đặt phòng này đã hủy hoặc hết hạn giữ chỗ");
            default -> throw alreadyPaid();
        }
        if (booking.expiresAt().isBefore(now.plus(minRemainingHold))) {
            throw notPayable("Thời gian giữ chỗ còn quá ngắn để thanh toán, vui lòng đặt lại");
        }
        // Chưa có màn hình cho supplier xác nhận, nên thu tiền lúc này thì booking sẽ kẹt.
        if (!"INSTANT".equals(booking.confirmationMode())) {
            throw ApiException.conflict(
                    "MANUAL_CONFIRMATION_UNSUPPORTED", "Chỗ nghỉ này cần xác nhận thủ công, hiện chưa thanh toán được");
        }
    }

    public PaymentView get(UUID clientId, Long bookingId) {
        Payment payment = payments.findByBooking(bookingId, clientId)
                .orElseThrow(() -> ApiException.notFound("Đặt phòng này chưa có thanh toán nào"));
        Attempt last = payments.lastAttempt(payment.id());
        return new PaymentView(
                payment.id(),
                payment.bookingId(),
                payment.amount(),
                payment.status(),
                new AttemptView(last.method(), last.status(), last.failureReason(), last.createdAt()),
                refunds.list(payment.id()));
    }

    private static String newTxnRef() {
        return "TB" + UUID.randomUUID().toString().replace("-", "");
    }

    private static ApiException alreadyPaid() {
        return ApiException.conflict("ALREADY_PAID", "Đặt phòng này đã được thanh toán");
    }

    private static ApiException notPayable(String detail) {
        return ApiException.conflict("BOOKING_NOT_PAYABLE", detail);
    }
}
