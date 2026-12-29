package vn.travelbook.payment.gateway;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Một cổng thanh toán. Không giữ trạng thái và không đụng tới database. */
public interface PaymentGateway {

    /** @param txnRef mã đơn của mình ở phía cổng, không trùng giữa các lần trả */
    record Order(String txnRef, long amount, String description, Instant expiresAt, String returnUrl) {}

    /** @param failureReason câu tiếng Việt cho khách, null khi thành công */
    record Notice(String txnRef, long amount, String gatewayTxnId, boolean succeeded, String failureReason) {}

    record RefundOrder(UUID refundId, String txnRef, String gatewayTxnId, long amount) {}

    enum RefundResult {
        SUCCEEDED,
        /** Cổng trả lời chắc chắn là chưa hoàn, gửi lại được. */
        REJECTED,
        /** Không biết đã hoàn hay chưa: gửi lại có thể hoàn hai lần. */
        UNKNOWN
    }

    /** Tên trong contract, ví dụ {@code SIMULATOR}; viết thường là tên trong đường dẫn webhook. */
    String method();

    String redirectUrl(Order order);

    /** Rỗng khi chữ ký sai. */
    Optional<Notice> verify(Map<String, String> params);

    /** Tham số chữ ký, không lưu vào database. */
    String signatureParam();

    RefundResult refund(RefundOrder order);
}
