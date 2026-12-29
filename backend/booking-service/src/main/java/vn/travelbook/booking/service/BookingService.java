package vn.travelbook.booking.service;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.booking.dto.BookingViews.Actor;
import vn.travelbook.booking.dto.BookingViews.BookingDetail;
import vn.travelbook.booking.dto.BookingViews.BookingSummary;
import vn.travelbook.booking.dto.CreateBookingRequest;
import vn.travelbook.booking.event.BookingEvents;
import vn.travelbook.booking.model.BookingStatus;
import vn.travelbook.booking.model.PriceBreakdown;
import vn.travelbook.booking.model.PriceBreakdown.NightlyPrice;
import vn.travelbook.booking.model.StayPeriod;
import vn.travelbook.booking.repository.BookingRepository;
import vn.travelbook.booking.repository.BookingRepository.Existing;
import vn.travelbook.booking.repository.BookingRepository.Hold;
import vn.travelbook.booking.repository.CatalogRefs;
import vn.travelbook.booking.repository.CatalogRefs.PropertyRef;
import vn.travelbook.booking.repository.CatalogRefs.RoomTypeRef;
import vn.travelbook.booking.repository.InventoryRepository;
import vn.travelbook.booking.repository.InventoryRepository.Night;
import vn.travelbook.booking.repository.SagaRepository;
import vn.travelbook.common.web.ApiException;
import vn.travelbook.common.web.CursorPage;
import vn.travelbook.common.web.Cursors;

/** Booking của khách. */
@Service
@PreAuthorize("hasAuthority('booking:create')")
public class BookingService {

    public record CreateResult(BookingDetail booking, boolean replayed) {}

    private record Created(Long bookingId, boolean replayed) {}

    private final CatalogRefs refs;
    private final InventoryRepository inventory;
    private final BookingRepository bookings;
    private final BookingCancellation cancellation;
    private final SagaRepository sagas;
    private final BookingEvents events;
    private final TransactionTemplate tx;
    private final JsonMapper json;
    private final Clock clock;
    private final Duration holdDuration;
    private final Counter createdCounter;

    BookingService(
            CatalogRefs refs,
            InventoryRepository inventory,
            BookingRepository bookings,
            BookingCancellation cancellation,
            SagaRepository sagas,
            BookingEvents events,
            TransactionTemplate tx,
            JsonMapper json,
            Clock clock,
            MeterRegistry metrics,
            @Value("${travelbook.booking.hold-duration}") Duration holdDuration) {
        this.refs = refs;
        this.inventory = inventory;
        this.bookings = bookings;
        this.cancellation = cancellation;
        this.sagas = sagas;
        this.events = events;
        this.tx = tx;
        this.json = json;
        this.clock = clock;
        this.holdDuration = holdDuration;
        this.createdCounter = metrics.counter("booking.created");
    }

    public CreateResult create(UUID clientId, String idempotencyKey, CreateBookingRequest request) {
        String hash = hash(request);
        Created created = replay(clientId, idempotencyKey, hash).orElse(null);
        if (created == null) {
            StayPeriod stay = StayPeriod.of(request.checkIn(), request.checkOut(), clock);
            try {
                created = tx.execute(status -> hold(clientId, idempotencyKey, hash, request, stay));
            } catch (DuplicateKeyException e) {
                // Hai request cùng key chạy đồng thời: bên này đã rollback, trả booking của bên kia.
                created = replay(clientId, idempotencyKey, hash).orElseThrow(() -> e);
            }
        }
        if (!created.replayed()) {
            createdCounter.increment();
        }
        return new CreateResult(get(clientId, created.bookingId()), created.replayed());
    }

    /** Một transaction ngắn: khóa các đêm, giữ phòng, tạo booking và ghi outbox. */
    private Created hold(
            UUID clientId, String idempotencyKey, String hash, CreateBookingRequest request, StayPeriod stay) {
        RoomTypeRef roomType = refs.openRoomType(request.roomTypeId())
                .orElseThrow(() -> ApiException.notFound("Loại phòng này hiện không nhận đặt"));
        PropertyRef property = refs.property(roomType.propertyId()).orElseThrow();
        if (!roomType.fits(request.rooms(), request.adults(), request.children())) {
            throw ApiException.unprocessable("CAPACITY_EXCEEDED", "Số khách vượt quá sức chứa của phòng");
        }

        List<Night> nights = inventory.lock(roomType.roomTypeId(), stay.checkIn(), stay.checkOut());
        // Request trùng key có thể vừa giữ chỗ xong trong lúc request này chờ khóa.
        Optional<Created> replayed = replay(clientId, idempotencyKey, hash);
        if (replayed.isPresent()) {
            return replayed.get();
        }
        // Khác key nhưng cùng khách, cùng phòng, cùng ngày: thường là mở hai tab. Đã khóa các đêm nên không lọt.
        bookings.findActiveHold(clientId, roomType.roomTypeId(), stay, clock.instant()).ifPresent(id -> {
            throw ApiException.conflict("BOOKING_ALREADY_HELD", "Bạn đang giữ loại phòng này trong đúng ngày đã chọn")
                    .with("bookingId", id);
        });
        List<LocalDate> unavailable = unavailableDates(nights, stay, request.rooms());
        if (!unavailable.isEmpty()) {
            throw ApiException.conflict("ROOM_UNAVAILABLE", "Phòng vừa hết trong khoảng ngày bạn chọn")
                    .with("unavailableDates", unavailable);
        }
        PriceBreakdown price = PriceBreakdown.of(
                nights.stream().map(n -> new NightlyPrice(n.stayDate(), n.price())).toList(), request.rooms());
        if (request.expectedTotalAmount() != null && request.expectedTotalAmount() != price.totalAmount()) {
            throw ApiException.conflict("PRICE_CHANGED", "Giá phòng vừa thay đổi, vui lòng xem lại trước khi đặt")
                    .with("currentTotalAmount", price.totalAmount());
        }
        if (inventory.hold(roomType.roomTypeId(), stay, request.rooms()) != stay.nights()) {
            throw new IllegalStateException("Giữ chỗ sai số đêm dù đã khóa: loại phòng " + roomType.roomTypeId());
        }

        Instant now = clock.instant();
        Instant expiresAt = now.plus(holdDuration);
        Hold hold = bookings.insertPending(
                clientId, idempotencyKey, hash, request, property, roomType, price, now, expiresAt);
        bookings.addHistory(hold.id(), BookingStatus.PENDING, Actor.CLIENT, null, now);
        sagas.start(hold.id(), now);
        events.created(hold, price.totalAmount(), expiresAt);
        return new Created(hold.id(), false);
    }

    private static List<LocalDate> unavailableDates(List<Night> nights, StayPeriod stay, int rooms) {
        Map<LocalDate, Night> byDate =
                nights.stream().collect(Collectors.toMap(Night::stayDate, Function.identity()));
        return stay.dates().stream()
                .filter(date -> !byDate.containsKey(date) || byDate.get(date).available() < rooms)
                .toList();
    }

    private Optional<Created> replay(UUID clientId, String idempotencyKey, String hash) {
        Optional<Existing> existing = bookings.findByIdempotencyKey(clientId, idempotencyKey);
        existing.filter(e -> !e.requestHash().equals(hash)).ifPresent(e -> {
            throw ApiException.unprocessable(
                    "IDEMPOTENCY_KEY_REUSED", "Idempotency-Key đã dùng cho một yêu cầu đặt phòng khác");
        });
        return existing.map(e -> new Created(e.id(), true));
    }

    public BookingDetail get(UUID clientId, Long bookingId) {
        return bookings.find(bookingId, clientId, clock.instant()).orElseThrow(BookingService::notFound);
    }

    public CursorPage<BookingSummary> list(UUID clientId, BookingStatus.Group group, String cursor, int limit) {
        List<String> statuses = group == null
                ? Arrays.stream(BookingStatus.values()).map(Enum::name).toList()
                : group.statusNames();
        Long before = Cursors.decode(cursor);
        return CursorPage.of(
                bookings.list(clientId, statuses, before == null ? Long.MAX_VALUE : before, limit + 1),
                limit,
                BookingSummary::id);
    }

    public BookingDetail cancel(UUID clientId, Long bookingId, String reason) {
        if (!bookings.belongsTo(bookingId, clientId)) {
            throw notFound();
        }
        if (!cancellation.cancel(bookingId, Actor.CLIENT, reason)) {
            throw ApiException.conflict(
                    "BOOKING_NOT_PENDING", "Booking đã hết hạn giữ chỗ, đã hủy hoặc đã được xử lý");
        }
        return get(clientId, bookingId);
    }

    private static ApiException notFound() {
        return ApiException.notFound("Không tìm thấy booking");
    }

    private String hash(CreateBookingRequest request) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(json.writeValueAsString(request).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
