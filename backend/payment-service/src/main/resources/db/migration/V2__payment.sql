-- Mỗi booking có một payment. Mọi thay đổi trạng thái đều khóa dòng này trước.
CREATE TABLE payment (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id      bigint      NOT NULL UNIQUE,
    client_id       uuid        NOT NULL,
    amount          bigint      NOT NULL CHECK (amount > 0),
    status          text        NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'COMPLETED', 'PARTIALLY_REFUNDED', 'REFUNDED')),
    paid_attempt_id bigint,
    -- Chỉ tính phần hoàn của lần trả được ghi nhận, không tính lần trả thừa.
    refunded_amount bigint      NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL,
    updated_at      timestamptz NOT NULL,
    CHECK (refunded_amount BETWEEN 0 AND amount),
    CHECK ((status = 'PENDING') = (paid_attempt_id IS NULL))
);

CREATE TABLE payment_attempt (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id      bigint      NOT NULL REFERENCES payment (id),
    idempotency_key text        NOT NULL,
    method          text        NOT NULL,
    txn_ref         text        NOT NULL UNIQUE,
    gateway_txn_id  text,
    status          text        NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED')),
    failure_reason  text,
    expires_at      timestamptz NOT NULL,
    created_at      timestamptz NOT NULL,
    updated_at      timestamptz NOT NULL,
    UNIQUE (payment_id, idempotency_key),
    UNIQUE (method, gateway_txn_id),
    CHECK (status <> 'SUCCEEDED' OR gateway_txn_id IS NOT NULL)
);
ALTER TABLE payment ADD FOREIGN KEY (paid_attempt_id) REFERENCES payment_attempt (id);

CREATE TABLE refund (
    -- Do bên yêu cầu sinh, nên lệnh gửi lặp không hoàn hai lần.
    id          uuid PRIMARY KEY,
    attempt_id  bigint      NOT NULL REFERENCES payment_attempt (id),
    amount      bigint      NOT NULL CHECK (amount > 0),
    reason      text        NOT NULL CHECK (reason IN ('LATE_PAYMENT', 'DUPLICATE_PAYMENT')),
    status      text        NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PROCESSING', 'SUCCEEDED', 'MANUAL_REVIEW')),
    tries       int         NOT NULL DEFAULT 0,
    next_try_at timestamptz NOT NULL,
    last_error  text,
    created_at  timestamptz NOT NULL,
    updated_at  timestamptz NOT NULL
);
CREATE INDEX refund_attempt_idx ON refund (attempt_id);
CREATE INDEX refund_due_idx ON refund (next_try_at) WHERE status IN ('PENDING', 'PROCESSING');

-- Mọi thông báo hợp lệ của cổng thanh toán, chỉ thêm, dùng để tra soát.
CREATE TABLE gateway_message (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    method      text        NOT NULL,
    txn_ref     text        NOT NULL,
    params      jsonb       NOT NULL,
    result      text        NOT NULL,
    received_at timestamptz NOT NULL
);
CREATE INDEX gateway_message_txn_ref_idx ON gateway_message (txn_ref);
