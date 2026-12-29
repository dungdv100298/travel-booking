package vn.travelbook.payment.dto;

import java.time.Instant;
import java.util.List;
import vn.travelbook.payment.model.AttemptStatus;
import vn.travelbook.payment.model.PaymentStatus;
import vn.travelbook.payment.repository.RefundRepository.RefundView;

/** Dữ liệu trả về, khớp docs/contracts/payment.yaml. */
public final class PaymentViews {

    private PaymentViews() {}

    public record PaymentRedirect(Long paymentId, String redirectUrl, Instant expiresAt) {}

    public record AttemptView(String method, AttemptStatus status, String failureReason, Instant createdAt) {}

    public record PaymentView(
            Long id,
            Long bookingId,
            long amount,
            PaymentStatus status,
            AttemptView lastAttempt,
            List<RefundView> refunds) {}
}
