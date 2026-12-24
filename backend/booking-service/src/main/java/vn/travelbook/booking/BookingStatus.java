package vn.travelbook.booking;

import java.util.List;

public enum BookingStatus {
    PENDING,
    PENDING_SUPPLIER,
    CONFIRMED,
    CHECKED_IN,
    CHECKED_OUT,
    CANCELLED,
    NO_SHOW,
    REFUNDED;

    /** Tab ở trang "Đặt phòng của tôi". */
    public enum Group {
        UPCOMING(PENDING, PENDING_SUPPLIER, CONFIRMED),
        STAYING(CHECKED_IN),
        PAST(CHECKED_OUT, NO_SHOW),
        CANCELLED(BookingStatus.CANCELLED, REFUNDED);

        private final List<BookingStatus> statuses;

        Group(BookingStatus... statuses) {
            this.statuses = List.of(statuses);
        }

        List<String> statusNames() {
            return statuses.stream().map(Enum::name).toList();
        }
    }
}
