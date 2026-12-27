package vn.travelbook.booking.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.travelbook.booking.dto.BookingViews.BookingDetail;
import vn.travelbook.booking.dto.BookingViews.BookingSummary;
import vn.travelbook.booking.dto.CreateBookingRequest;
import vn.travelbook.booking.model.BookingStatus;
import vn.travelbook.booking.service.BookingService;
import vn.travelbook.common.security.CurrentUser;
import vn.travelbook.common.web.CursorPage;

@RestController
@RequestMapping("/api/v1/bookings")
class BookingController {

    record CancelRequest(@NotBlank @Size(max = 500) String reason) {}

    private final BookingService service;

    BookingController(BookingService service) {
        this.service = service;
    }

    @PostMapping
    ResponseEntity<BookingDetail> create(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") @Pattern(regexp = "[A-Za-z0-9_-]{8,100}") String idempotencyKey,
            @Valid @RequestBody CreateBookingRequest request) {
        BookingService.CreateResult result = service.create(CurrentUser.from(jwt).id(), idempotencyKey, request);
        return ResponseEntity.status(result.replayed() ? HttpStatus.OK : HttpStatus.CREATED).body(result.booking());
    }

    @GetMapping
    CursorPage<BookingSummary> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) BookingStatus.Group group,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
        return service.list(CurrentUser.from(jwt).id(), group, cursor, limit);
    }

    @GetMapping("/{id}")
    BookingDetail get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return service.get(CurrentUser.from(jwt).id(), id);
    }

    @PostMapping("/{id}/cancel")
    BookingDetail cancel(
            @AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody CancelRequest request) {
        return service.cancel(CurrentUser.from(jwt).id(), id, request.reason());
    }
}
