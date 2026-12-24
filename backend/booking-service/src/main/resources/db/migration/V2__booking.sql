-- Bản sao từ catalog, dựng bằng event. version chặn event cũ ghi đè event mới.
CREATE TABLE property_ref (
    property_id         bigint PRIMARY KEY,
    version             bigint NOT NULL,
    supplier_id         uuid   NOT NULL,
    status              text   NOT NULL,
    slug                text   NOT NULL,
    name                text   NOT NULL,
    type                text   NOT NULL,
    star_rating         int,
    address             text   NOT NULL,
    city                text   NOT NULL,
    image_url           text,
    check_in_time       text   NOT NULL,
    check_out_time      text   NOT NULL,
    cancellation_policy text   NOT NULL,
    confirmation_mode   text   NOT NULL
);

CREATE TABLE room_type_ref (
    room_type_id bigint PRIMARY KEY,
    version      bigint  NOT NULL,
    property_id  bigint  NOT NULL,
    name         text    NOT NULL,
    max_adults   int     NOT NULL,
    max_children int     NOT NULL,
    total_rooms  int     NOT NULL,
    base_price   bigint  NOT NULL,
    active       boolean NOT NULL
);
CREATE INDEX room_type_ref_property_idx ON room_type_ref (property_id);

-- Một dòng cho mỗi đêm đã mở bán. Không có dòng nghĩa là chưa mở bán.
CREATE TABLE room_inventory (
    room_type_id bigint  NOT NULL,
    stay_date    date    NOT NULL,
    total        int     NOT NULL,
    held         int     NOT NULL DEFAULT 0,
    booked       int     NOT NULL DEFAULT 0,
    blocked      boolean NOT NULL DEFAULT false,
    block_reason text,
    price        bigint  NOT NULL CHECK (price > 0),
    PRIMARY KEY (room_type_id, stay_date),
    CONSTRAINT room_inventory_not_oversold CHECK (held >= 0 AND booked >= 0 AND held + booked <= total)
);

CREATE SEQUENCE booking_code_seq;

CREATE TABLE booking (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                text        NOT NULL UNIQUE,
    client_id           uuid        NOT NULL,
    idempotency_key     text        NOT NULL,
    request_hash        text        NOT NULL,
    status              text        NOT NULL CHECK (status IN (
        'PENDING', 'PENDING_SUPPLIER', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW', 'REFUNDED')),
    supplier_id         uuid        NOT NULL,
    property_id         bigint      NOT NULL,
    room_type_id        bigint      NOT NULL,
    check_in            date        NOT NULL,
    check_out           date        NOT NULL,
    rooms               int         NOT NULL CHECK (rooms > 0),
    adults              int         NOT NULL CHECK (adults > 0),
    children            int         NOT NULL CHECK (children >= 0),
    guest_name          text        NOT NULL,
    guest_email         text        NOT NULL,
    guest_phone         text        NOT NULL,
    special_requests    text,
    -- Snapshot tại thời điểm đặt
    property_snapshot   jsonb       NOT NULL,
    room_type_name      text        NOT NULL,
    cancellation_policy text        NOT NULL,
    confirmation_mode   text        NOT NULL,
    nightly_prices      jsonb       NOT NULL,
    unit_price          bigint      NOT NULL,
    subtotal            bigint      NOT NULL,
    tax_amount          bigint      NOT NULL,
    service_fee         bigint      NOT NULL,
    discount_amount     bigint      NOT NULL,
    total_amount        bigint      NOT NULL CHECK (total_amount >= 0),
    expires_at          timestamptz NOT NULL,
    created_at          timestamptz NOT NULL,
    updated_at          timestamptz NOT NULL,
    CHECK (check_out > check_in),
    CHECK (total_amount = subtotal + tax_amount + service_fee - discount_amount),
    CONSTRAINT booking_idempotency_key UNIQUE (client_id, idempotency_key)
);
CREATE INDEX booking_client_idx ON booking (client_id, id DESC);
CREATE INDEX booking_supplier_idx ON booking (supplier_id, status, check_in);
CREATE INDEX booking_expiry_idx ON booking (expires_at) WHERE status = 'PENDING';

CREATE TABLE booking_status_history (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id bigint      NOT NULL REFERENCES booking (id),
    status     text        NOT NULL,
    actor      text        NOT NULL CHECK (actor IN ('CLIENT', 'SYSTEM')),
    reason     text,
    at         timestamptz NOT NULL
);
CREATE INDEX booking_status_history_booking_idx ON booking_status_history (booking_id, id);
