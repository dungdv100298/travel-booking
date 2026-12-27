package vn.travelbook.booking.dto;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import vn.travelbook.booking.model.BookingStatus;
import vn.travelbook.booking.model.PriceBreakdown;

/** Dữ liệu trả về, khớp docs/contracts/booking.yaml. */
public final class BookingViews {

    private BookingViews() {}

    public record PropertySnapshot(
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

    public record RoomTypeSnapshot(Long id, String name) {}

    public record BookingSummary(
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

    public record Cancellation(Actor by, String reason, Instant at) {}

    public record StatusChange(BookingStatus status, Actor actor, String reason, Instant at) {}

    public record BookingDetail(
            @JsonUnwrapped BookingSummary summary,
            CreateBookingRequest.Guest guest,
            String specialRequests,
            PriceBreakdown price,
            String cancellationPolicy,
            String confirmationMode,
            Cancellation cancellation,
            List<StatusChange> statusHistory,
            Instant serverTime) {}

    public enum Actor {
        CLIENT,
        SYSTEM
    }
}
