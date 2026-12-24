CREATE TABLE amenity (
    code       text PRIMARY KEY,
    name       text NOT NULL,
    sort_order int  NOT NULL
);

INSERT INTO amenity (code, name, sort_order) VALUES
    ('WIFI', 'Wifi miễn phí', 1),
    ('POOL', 'Hồ bơi', 2),
    ('BREAKFAST', 'Bữa sáng', 3),
    ('PARKING', 'Bãi đỗ xe', 4),
    ('GYM', 'Phòng gym', 5),
    ('SPA', 'Spa', 6),
    ('RESTAURANT', 'Nhà hàng', 7),
    ('BAR', 'Quầy bar', 8),
    ('AIRPORT_SHUTTLE', 'Đưa đón sân bay', 9),
    ('BEACH_ACCESS', 'Gần bãi biển', 10),
    ('ELEVATOR', 'Thang máy', 11),
    ('LAUNDRY', 'Giặt ủi', 12),
    ('KITCHEN', 'Bếp', 13),
    ('PET_FRIENDLY', 'Cho phép thú cưng', 14),
    ('FAMILY_ROOM', 'Phòng gia đình', 15),
    ('RECEPTION_24H', 'Lễ tân 24/7', 16),
    ('AIR_CONDITIONING', 'Điều hòa', 17),
    ('TV', 'Smart TV', 18),
    ('BATHTUB', 'Bồn tắm', 19),
    ('JACUZZI', 'Bể sục', 20),
    ('MINIBAR', 'Minibar', 21),
    ('BALCONY', 'Ban công', 22),
    ('SEA_VIEW', 'Hướng biển', 23),
    ('CITY_VIEW', 'Hướng thành phố', 24);

CREATE TABLE property (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug                text             NOT NULL UNIQUE,
    supplier_id         uuid             NOT NULL,
    supplier_name       text             NOT NULL,
    name                text             NOT NULL,
    type                text             NOT NULL,
    star_rating         int CHECK (star_rating BETWEEN 1 AND 5),
    short_description   text             NOT NULL,
    description         text             NOT NULL,
    street              text             NOT NULL,
    ward                text,
    district            text             NOT NULL,
    city                text             NOT NULL,
    city_slug           text             NOT NULL,
    search_slug         text             NOT NULL,
    latitude            double precision,
    longitude           double precision,
    amenities           text[]           NOT NULL DEFAULT '{}',
    custom_amenities    text[]           NOT NULL DEFAULT '{}',
    house_rules         text[]           NOT NULL DEFAULT '{}',
    check_in_time       time             NOT NULL,
    check_out_time      time             NOT NULL,
    cancellation_policy text             NOT NULL,
    confirmation_mode   text             NOT NULL,
    status              text             NOT NULL
        CHECK (status IN ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED')),
    rejection_reason    text,
    submitted_at        timestamptz,
    created_at          timestamptz      NOT NULL,
    updated_at          timestamptz      NOT NULL,
    version             bigint           NOT NULL
);
CREATE INDEX property_supplier_idx ON property (supplier_id, id DESC);
CREATE INDEX property_status_idx ON property (status, id);

CREATE TABLE property_image (
    property_id bigint NOT NULL REFERENCES property (id),
    position    int    NOT NULL,
    url         text   NOT NULL,
    caption     text,
    PRIMARY KEY (property_id, position)
);

CREATE TABLE room_type (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id  bigint      NOT NULL REFERENCES property (id),
    name         text        NOT NULL,
    description  text        NOT NULL,
    area_sqm     int,
    bed_type     text        NOT NULL,
    max_adults   int         NOT NULL CHECK (max_adults > 0),
    max_children int         NOT NULL CHECK (max_children >= 0),
    amenities    text[]      NOT NULL DEFAULT '{}',
    total_rooms  int         NOT NULL CHECK (total_rooms > 0),
    base_price   bigint      NOT NULL CHECK (base_price > 0),
    active       boolean     NOT NULL,
    created_at   timestamptz NOT NULL,
    updated_at   timestamptz NOT NULL,
    version      bigint      NOT NULL
);
CREATE INDEX room_type_property_idx ON room_type (property_id, id);

CREATE TABLE room_type_image (
    room_type_id bigint NOT NULL REFERENCES room_type (id),
    position     int    NOT NULL,
    url          text   NOT NULL,
    caption      text,
    PRIMARY KEY (room_type_id, position)
);

-- Audit log duyệt listing (ST-C07): chỉ được thêm.
CREATE TABLE property_review_log (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id bigint      NOT NULL REFERENCES property (id),
    action      text        NOT NULL CHECK (action IN ('SUBMITTED', 'RESUBMITTED_BY_EDIT', 'APPROVED', 'REJECTED')),
    actor_id    uuid        NOT NULL,
    actor_name  text        NOT NULL,
    reason      text,
    at          timestamptz NOT NULL
);
CREATE INDEX property_review_log_property_idx ON property_review_log (property_id, id);

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Bảng % chỉ được thêm dòng', TG_TABLE_NAME;
END $$;
CREATE TRIGGER property_review_log_append_only
    BEFORE UPDATE OR DELETE ON property_review_log
    FOR EACH ROW EXECUTE FUNCTION forbid_change();
