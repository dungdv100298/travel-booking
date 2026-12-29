package vn.travelbook.booking.repository;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.travelbook.booking.model.StayPeriod;

/** Thứ tự khóa luôn là stay_date tăng dần, ở mọi thao tác ghi, để không deadlock. */
@Repository
public class InventoryRepository {

    public record Night(
            Long roomTypeId,
            LocalDate stayDate,
            int total,
            int held,
            int booked,
            boolean blocked,
            String blockReason,
            long price) {

        public int available() {
            return blocked ? 0 : total - held - booked;
        }
    }

    private final JdbcClient jdbc;

    InventoryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Các đêm trong [from, to), không khóa. */
    public List<Night> find(List<Long> roomTypeIds, LocalDate from, LocalDate to) {
        return jdbc.sql("""
                SELECT * FROM room_inventory
                 WHERE room_type_id IN (:ids) AND stay_date >= :from AND stay_date < :to
                 ORDER BY room_type_id, stay_date
                """)
                .param("ids", roomTypeIds)
                .param("from", from)
                .param("to", to)
                .query(Night.class)
                .list();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public List<Night> lock(Long roomTypeId, LocalDate from, LocalDate to) {
        jdbc.sql("SET LOCAL lock_timeout = '2s'").update();
        return jdbc.sql("""
                SELECT * FROM room_inventory
                 WHERE room_type_id = :id AND stay_date >= :from AND stay_date < :to
                 ORDER BY stay_date
                   FOR UPDATE
                """)
                .param("id", roomTypeId)
                .param("from", from)
                .param("to", to)
                .query(Night.class)
                .list();
    }

    /** Trả về số đêm giữ được; khác số đêm của kỳ lưu trú thì phải rollback. */
    @Transactional(propagation = Propagation.MANDATORY)
    public int hold(Long roomTypeId, StayPeriod stay, int rooms) {
        return jdbc.sql("""
                UPDATE room_inventory SET held = held + :rooms
                 WHERE room_type_id = :id AND stay_date >= :from AND stay_date < :to
                   AND NOT blocked AND total - held - booked >= :rooms
                """)
                .param("id", roomTypeId)
                .param("from", stay.checkIn())
                .param("to", stay.checkOut())
                .param("rooms", rooms)
                .update();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void releaseHeld(Long roomTypeId, StayPeriod stay, int rooms) {
        takeFromHeld(roomTypeId, stay, rooms, 0);
    }

    /** Khách đã trả tiền: phòng chuyển từ đang giữ sang đã đặt, số phòng trống không đổi. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void bookHeld(Long roomTypeId, StayPeriod stay, int rooms) {
        takeFromHeld(roomTypeId, stay, rooms, rooms);
    }

    private void takeFromHeld(Long roomTypeId, StayPeriod stay, int rooms, int booked) {
        lock(roomTypeId, stay.checkIn(), stay.checkOut());
        int changed = jdbc.sql("""
                UPDATE room_inventory SET held = held - :rooms, booked = booked + :booked
                 WHERE room_type_id = :id AND stay_date >= :from AND stay_date < :to
                """)
                .param("id", roomTypeId)
                .param("from", stay.checkIn())
                .param("to", stay.checkOut())
                .param("rooms", rooms)
                .param("booked", booked)
                .update();
        if (changed != stay.nights()) {
            throw new IllegalStateException("Chuyển phòng đang giữ sai số đêm: loại phòng " + roomTypeId + ", " + stay);
        }
    }

    /** Tạo đêm mới hoặc sửa đêm đã mở bán; giá trị null thì giữ nguyên (đêm mới lấy giá trị mặc định). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void upsert(
            Long roomTypeId,
            LocalDate from,
            LocalDate toInclusive,
            Set<DayOfWeek> days,
            Integer total,
            int defaultTotal,
            Long price,
            long defaultPrice,
            Boolean blocked,
            String blockReason) {
        jdbc.sql("""
                INSERT INTO room_inventory AS i (room_type_id, stay_date, total, price, blocked, block_reason)
                SELECT :id, d::date, coalesce(CAST(:total AS int), :defaultTotal),
                       coalesce(CAST(:price AS bigint), :defaultPrice),
                       coalesce(CAST(:blocked AS boolean), false), CAST(:blockReason AS text)
                  FROM generate_series(CAST(:from AS timestamp), CAST(:to AS timestamp), interval '1 day') d
                 WHERE extract(isodow FROM d) IN (:days)
                 ORDER BY d
                ON CONFLICT (room_type_id, stay_date) DO UPDATE SET
                    total = coalesce(CAST(:total AS int), i.total),
                    price = coalesce(CAST(:price AS bigint), i.price),
                    blocked = coalesce(CAST(:blocked AS boolean), i.blocked),
                    block_reason = CASE WHEN CAST(:blocked AS boolean) IS NULL THEN i.block_reason
                                        ELSE CAST(:blockReason AS text) END
                """)
                .param("id", roomTypeId)
                .param("from", from)
                .param("to", toInclusive)
                .param("days", days.stream().map(DayOfWeek::getValue).toList())
                .param("total", total)
                .param("defaultTotal", defaultTotal)
                .param("price", price)
                .param("defaultPrice", defaultPrice)
                .param("blocked", blocked)
                .param("blockReason", blockReason)
                .update();
    }
}
