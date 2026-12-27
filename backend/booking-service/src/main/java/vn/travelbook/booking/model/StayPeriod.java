package vn.travelbook.booking.model;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import vn.travelbook.common.web.ApiException;

/** Các đêm từ checkIn đến trước checkOut. */
public record StayPeriod(LocalDate checkIn, LocalDate checkOut) {

    public static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    static final int MAX_NIGHTS = 30;

    public static StayPeriod of(LocalDate checkIn, LocalDate checkOut, Clock clock) {
        if (checkIn.isBefore(today(clock))) {
            throw ApiException.invalid("checkIn", "Không được ở quá khứ");
        }
        if (!checkOut.isAfter(checkIn)) {
            throw ApiException.invalid("checkOut", "Phải sau ngày nhận phòng");
        }
        if (ChronoUnit.DAYS.between(checkIn, checkOut) > MAX_NIGHTS) {
            throw ApiException.invalid("checkOut", "Tối đa " + MAX_NIGHTS + " đêm");
        }
        return new StayPeriod(checkIn, checkOut);
    }

    public static LocalDate today(Clock clock) {
        return LocalDate.now(clock.withZone(VIETNAM));
    }

    public int nights() {
        return (int) ChronoUnit.DAYS.between(checkIn, checkOut);
    }

    public List<LocalDate> dates() {
        return checkIn.datesUntil(checkOut).toList();
    }
}
