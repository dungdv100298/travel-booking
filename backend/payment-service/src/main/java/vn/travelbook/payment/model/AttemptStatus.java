package vn.travelbook.payment.model;

/** PENDING gồm cả lần trả khách đã bỏ dở: chỉ cổng thanh toán mới biết chắc kết quả. */
public enum AttemptStatus {
    PENDING,
    SUCCEEDED,
    FAILED
}
