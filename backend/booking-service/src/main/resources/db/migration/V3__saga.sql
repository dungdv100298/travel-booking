-- Tiến độ của saga đặt phòng, đổi cùng transaction với booking.status. Nhìn bảng này là biết booking đang chờ ai.
CREATE TABLE saga_instance (
    booking_id    bigint PRIMARY KEY REFERENCES booking (id),
    step          text        NOT NULL CHECK (step IN ('AWAITING_PAYMENT', 'REFUNDING', 'DONE')),
    payment_id    bigint,
    refund_id     uuid UNIQUE,
    refund_amount bigint,
    updated_at    timestamptz NOT NULL,
    CHECK (step <> 'REFUNDING' OR (payment_id IS NOT NULL AND refund_id IS NOT NULL AND refund_amount > 0))
);
CREATE INDEX saga_instance_open_idx ON saga_instance (step, updated_at) WHERE step <> 'DONE';

INSERT INTO saga_instance (booking_id, step, updated_at)
SELECT id, CASE WHEN status = 'PENDING' THEN 'AWAITING_PAYMENT' ELSE 'DONE' END, now() FROM booking;
