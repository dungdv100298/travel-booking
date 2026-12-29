package vn.travelbook.booking.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.booking.dto.BookingViews.Actor;
import vn.travelbook.booking.dto.BookingViews.BookingDetail;
import vn.travelbook.booking.dto.BookingViews.BookingSummary;
import vn.travelbook.booking.dto.BookingViews.Cancellation;
import vn.travelbook.booking.dto.BookingViews.PropertySnapshot;
import vn.travelbook.booking.dto.BookingViews.RoomTypeSnapshot;
import vn.travelbook.booking.dto.BookingViews.StatusChange;
import vn.travelbook.booking.dto.CreateBookingRequest;
import vn.travelbook.booking.model.BookingStatus;
import vn.travelbook.booking.model.PriceBreakdown;
import vn.travelbook.booking.model.StayPeriod;
import vn.travelbook.booking.repository.CatalogRefs.PropertyRef;
import vn.travelbook.booking.repository.CatalogRefs.RoomTypeRef;

@Repository
public class BookingRepository {

    public record Existing(Long id, String requestHash) {}

    /** Phần của booking cần để nhả phòng và phát event. */
    public record Hold(
            Long id,
            String code,
            UUID clientId,
            UUID supplierId,
            Long propertyId,
            Long roomTypeId,
            LocalDate checkIn,
            LocalDate checkOut,
            int rooms) {

        public StayPeriod stay() {
            return new StayPeriod(checkIn, checkOut);
        }
    }

    private final JdbcClient jdbc;
    private final JsonMapper json;

    BookingRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public Optional<Existing> findByIdempotencyKey(UUID clientId, String key) {
        return jdbc.sql("SELECT id, request_hash FROM booking WHERE client_id = ? AND idempotency_key = ?")
                .params(clientId, key)
                .query(Existing.class)
                .optional();
    }

    /** Booking khách đang giữ cho đúng loại phòng và ngày này. Quá hạn mà job chưa nhả thì không tính. */
    public Optional<Long> findActiveHold(UUID clientId, Long roomTypeId, StayPeriod stay, Instant now) {
        return jdbc.sql("""
                SELECT id FROM booking
                 WHERE client_id = :clientId AND status = 'PENDING' AND room_type_id = :roomTypeId
                   AND check_in = :checkIn AND check_out = :checkOut AND expires_at > :now
                 ORDER BY id DESC LIMIT 1
                """)
                .param("clientId", clientId)
                .param("roomTypeId", roomTypeId)
                .param("checkIn", stay.checkIn())
                .param("checkOut", stay.checkOut())
                .param("now", Timestamp.from(now))
                .query(Long.class)
                .optional();
    }

    public Hold insertPending(
            UUID clientId,
            String idempotencyKey,
            String requestHash,
            CreateBookingRequest request,
            PropertyRef property,
            RoomTypeRef roomType,
            PriceBreakdown price,
            Instant now,
            Instant expiresAt) {
        PropertySnapshot snapshot = new PropertySnapshot(
                property.propertyId(),
                property.slug(),
                property.name(),
                property.type(),
                property.starRating(),
                property.address(),
                property.city(),
                property.imageUrl(),
                property.checkInTime(),
                property.checkOutTime());
        return jdbc.sql("""
                INSERT INTO booking (code, client_id, idempotency_key, request_hash, status, supplier_id, property_id,
                                     room_type_id, check_in, check_out, rooms, adults, children, guest_name, guest_email, guest_phone,
                                     special_requests, property_snapshot, room_type_name, cancellation_policy,
                                     confirmation_mode, nightly_prices, unit_price, subtotal, tax_amount, service_fee,
                                     discount_amount, total_amount, expires_at, created_at, updated_at)
                VALUES ('TBK-' || :year || '-' || lpad(nextval('booking_code_seq')::text, 8, '0'),
                        :clientId, :key, :hash, 'PENDING', :supplierId, :propertyId, :roomTypeId,
                        :checkIn, :checkOut, :rooms, :adults, :children, :guestName, :guestEmail, :guestPhone,
                        :specialRequests, CAST(:property AS jsonb), :roomTypeName, :cancellationPolicy,
                        :confirmationMode, CAST(:nightlyPrices AS jsonb), :unitPrice, :subtotal, :tax, :fee,
                        :discount, :total, :expiresAt, :now, :now)
                RETURNING id, code, client_id, supplier_id, property_id, room_type_id, check_in, check_out, rooms
                """)
                .param("year", String.valueOf(now.atZone(StayPeriod.VIETNAM).getYear()))
                .param("clientId", clientId)
                .param("key", idempotencyKey)
                .param("hash", requestHash)
                .param("supplierId", property.supplierId())
                .param("propertyId", property.propertyId())
                .param("roomTypeId", roomType.roomTypeId())
                .param("checkIn", request.checkIn())
                .param("checkOut", request.checkOut())
                .param("rooms", request.rooms())
                .param("adults", request.adults())
                .param("children", request.children())
                .param("guestName", request.guest().fullName())
                .param("guestEmail", request.guest().email())
                .param("guestPhone", request.guest().phone())
                .param("specialRequests", request.specialRequests())
                .param("property", json.writeValueAsString(snapshot))
                .param("roomTypeName", roomType.name())
                .param("cancellationPolicy", property.cancellationPolicy())
                .param("confirmationMode", property.confirmationMode())
                .param("nightlyPrices", json.writeValueAsString(price.nightlyPrices()))
                .param("unitPrice", price.averageNightlyPrice())
                .param("subtotal", price.subtotal())
                .param("tax", price.taxAmount())
                .param("fee", price.serviceFee())
                .param("discount", price.discountAmount())
                .param("total", price.totalAmount())
                .param("expiresAt", Timestamp.from(expiresAt))
                .param("now", Timestamp.from(now))
                .query(Hold.class)
                .single();
    }

    public void addHistory(Long bookingId, BookingStatus status, Actor actor, String reason, Instant at) {
        jdbc.sql("INSERT INTO booking_status_history (booking_id, status, actor, reason, at) VALUES (?, ?, ?, ?, ?)")
                .params(bookingId, status.name(), actor.name(), reason, Timestamp.from(at))
                .update();
    }

    /** Chuyển trạng thái có điều kiện: hủy, hết hạn và thanh toán đua nhau thì chỉ một bên thắng. */
    public Optional<Hold> cancelPending(Long bookingId, Instant now) {
        return changeStatus(bookingId, BookingStatus.PENDING, BookingStatus.CANCELLED, now);
    }

    private Optional<Hold> changeStatus(Long bookingId, BookingStatus from, BookingStatus to, Instant now) {
        return jdbc.sql("""
                UPDATE booking SET status = :to, updated_at = :now
                 WHERE id = :id AND status = :from
                RETURNING id, code, client_id, supplier_id, property_id, room_type_id, check_in, check_out, rooms
                """)
                .param("id", bookingId)
                .param("from", from.name())
                .param("to", to.name())
                .param("now", Timestamp.from(now))
                .query(Hold.class)
                .optional();
    }

    /** Đã thu tiền. Vẫn nhận khi quá hạn, miễn là phòng chưa nhả. */
    public Optional<Hold> confirmPending(Long bookingId, Instant now) {
        return changeStatus(bookingId, BookingStatus.PENDING, BookingStatus.CONFIRMED, now);
    }

    public Optional<Hold> markRefunded(Long bookingId, Instant now) {
        return changeStatus(bookingId, BookingStatus.CANCELLED, BookingStatus.REFUNDED, now);
    }

    public boolean belongsTo(Long bookingId, UUID clientId) {
        return jdbc.sql("SELECT count(*) FROM booking WHERE id = ? AND client_id = ?")
                        .params(bookingId, clientId)
                        .query(Long.class)
                        .single()
                == 1;
    }

    public List<Long> findExpired(Instant expiredBefore, int limit) {
        return jdbc.sql("SELECT id FROM booking WHERE status = 'PENDING' AND expires_at <= ? ORDER BY expires_at LIMIT ?")
                .params(Timestamp.from(expiredBefore), limit)
                .query(Long.class)
                .list();
    }

    public List<BookingSummary> list(UUID clientId, List<String> statuses, long before, int limit) {
        return jdbc.sql("""
                SELECT * FROM booking
                 WHERE client_id = :clientId AND status IN (:statuses) AND id < :before
                 ORDER BY id DESC LIMIT :limit
                """)
                .params(Map.of("clientId", clientId, "statuses", statuses, "before", before, "limit", limit))
                .query((rs, row) -> summary(rs))
                .list();
    }

    public Optional<BookingDetail> find(Long bookingId, UUID clientId, Instant serverTime) {
        List<StatusChange> history = jdbc.sql("""
                SELECT status, actor, reason, at FROM booking_status_history WHERE booking_id = ? ORDER BY id
                """)
                .param(bookingId)
                .query((rs, row) -> new StatusChange(
                        BookingStatus.valueOf(rs.getString("status")),
                        Actor.valueOf(rs.getString("actor")),
                        rs.getString("reason"),
                        rs.getTimestamp("at").toInstant()))
                .list();
        return jdbc.sql("SELECT * FROM booking WHERE id = ? AND client_id = ?")
                .params(bookingId, clientId)
                .query((rs, row) -> detail(rs, history, serverTime))
                .optional();
    }

    private BookingDetail detail(ResultSet rs, List<StatusChange> history, Instant serverTime) throws SQLException {
        PriceBreakdown price = new PriceBreakdown(
                List.of(json.readValue(rs.getString("nightly_prices"), PriceBreakdown.NightlyPrice[].class)),
                rs.getLong("unit_price"),
                rs.getLong("subtotal"),
                rs.getLong("tax_amount"),
                rs.getLong("service_fee"),
                rs.getLong("discount_amount"),
                rs.getLong("total_amount"));
        Cancellation cancellation = history.stream()
                .filter(change -> change.status() == BookingStatus.CANCELLED)
                .findFirst()
                .map(change -> new Cancellation(change.actor(), change.reason(), change.at()))
                .orElse(null);
        return new BookingDetail(
                summary(rs),
                new CreateBookingRequest.Guest(
                        rs.getString("guest_name"), rs.getString("guest_email"), rs.getString("guest_phone")),
                rs.getString("special_requests"),
                price,
                rs.getString("cancellation_policy"),
                rs.getString("confirmation_mode"),
                cancellation,
                history,
                serverTime);
    }

    private BookingSummary summary(ResultSet rs) throws SQLException {
        BookingStatus status = BookingStatus.valueOf(rs.getString("status"));
        StayPeriod stay = new StayPeriod(
                rs.getObject("check_in", LocalDate.class), rs.getObject("check_out", LocalDate.class));
        boolean pending = status == BookingStatus.PENDING;
        return new BookingSummary(
                rs.getLong("id"),
                rs.getString("code"),
                status,
                pending,
                json.readValue(rs.getString("property_snapshot"), PropertySnapshot.class),
                new RoomTypeSnapshot(rs.getLong("room_type_id"), rs.getString("room_type_name")),
                stay.checkIn(),
                stay.checkOut(),
                stay.nights(),
                rs.getInt("rooms"),
                rs.getInt("adults"),
                rs.getInt("children"),
                rs.getLong("total_amount"),
                pending ? rs.getTimestamp("expires_at").toInstant() : null,
                rs.getTimestamp("created_at").toInstant());
    }
}
