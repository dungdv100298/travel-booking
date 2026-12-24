package vn.travelbook.booking;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Dữ liệu trả về, khớp docs/contracts/booking.yaml. */
final class BookingViews {

    private BookingViews() {}

    record PropertySnapshot(
            Long id,
            String slug,
            String name,
            String type,
            Integer starRating,
            String address,
            String city,
            String imageUrl,
            String checkInTime,
            String checkOutTime) {}

    record RoomTypeSnapshot(Long id, String name) {}

    record BookingSummary(
            Long id,
            String code,
            BookingStatus status,
            boolean canCancel,
            PropertySnapshot property,
            RoomTypeSnapshot roomType,
            LocalDate checkIn,
            LocalDate checkOut,
            int nights,
            int rooms,
            int adults,
            int children,
            long totalAmount,
            Instant expiresAt,
            Instant createdAt) {}

    record Cancellation(Actor by, String reason, Instant at) {}

    record StatusChange(BookingStatus status, Actor actor, String reason, Instant at) {}

    record BookingDetail(
            @JsonUnwrapped BookingSummary summary,
            CreateBookingRequest.Guest guest,
            String specialRequests,
            PriceBreakdown price,
            String cancellationPolicy,
            String confirmationMode,
            Cancellation cancellation,
            List<StatusChange> statusHistory,
            Instant serverTime) {}

    enum Actor {
        CLIENT,
        SYSTEM
    }
}
