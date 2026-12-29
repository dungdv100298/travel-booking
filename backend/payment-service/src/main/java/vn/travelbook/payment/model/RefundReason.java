package vn.travelbook.payment.model;

public enum RefundReason {
    /** Tiền về khi booking đã hủy; saga ở booking-service yêu cầu và chờ kết quả. */
    LATE_PAYMENT,
    /** Khách trả hai lần; payment-service tự hoàn lần thừa, booking không liên quan. */
    DUPLICATE_PAYMENT
}
