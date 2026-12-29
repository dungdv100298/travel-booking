package vn.travelbook.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import vn.travelbook.booking.job.HoldExpiryJob;
import vn.travelbook.booking.model.StayPeriod;

class BookingApiTest extends IntegrationTest {

    @Autowired
    HoldExpiryJob expiryJob;

    @Test
    void createsPendingBookingWithSnapshotAndHold() {
        long room = openRoomType(3);

        Response created = book(client, UUID.randomUUID().toString(),
                bookingJson(room, DAY, DAY.plusDays(3), ", \"specialRequests\": \"Phòng tầng cao\""));

        assertThat(created.status()).isEqualTo(201);
        assertThat(created.<String>json("$.code")).matches("TBK-\\d{4}-\\d{8}");
        assertThat(created.<String>json("$.status")).isEqualTo("PENDING");
        assertThat(created.<Boolean>json("$.canCancel")).isTrue();
        assertThat(created.<Integer>json("$.nights")).isEqualTo(3);
        assertThat(created.<Integer>json("$.price.totalAmount")).isEqualTo(2_932_500);
        assertThat(created.<List<?>>json("$.price.nightlyPrices")).hasSize(3);
        assertThat(created.<String>json("$.guest.phone")).isEqualTo("0912345678");
        assertThat(created.<String>json("$.property.city")).isEqualTo("Hà Nội");
        assertThat(created.<List<String>>json("$.statusHistory[*].status")).containsExactly("PENDING");
        Duration hold = Duration.between(
                Instant.parse(created.json("$.createdAt")), Instant.parse(created.json("$.expiresAt")));
        assertThat(hold).isEqualTo(Duration.ofMinutes(15));
        assertThat(heldNights(room)).isEqualTo(3);
    }

    @Test
    void laterPriceChangeDoesNotAffectBooking() {
        long room = openRoomType(3);
        long id = book(client, room, DAY, DAY.plusDays(1)).id();

        updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"price\": 9000000}".formatted(DAY, DAY));

        assertThat(getBooking(client, id).<Integer>json("$.price.subtotal")).isEqualTo(850_000);
    }

    @Test
    void rejectsWhenPriceChanged() {
        long room = openRoomType(3);

        Response response = book(client, UUID.randomUUID().toString(),
                bookingJson(room, DAY, DAY.plusDays(3), ", \"expectedTotalAmount\": 1"));

        assertThat(response.status()).isEqualTo(409);
        assertThat(response.code()).isEqualTo("PRICE_CHANGED");
        assertThat(response.<Integer>json("$.currentTotalAmount")).isEqualTo(2_932_500);
        assertThat(heldNights(room)).isZero();
    }

    @Test
    void reportsBlockedAndUnopenedNights() {
        long room = openRoomType(3);
        LocalDate last = DAY.plusDays(19);
        updateInventory(supplier, room, "{\"from\": \"%s\", \"to\": \"%s\", \"blocked\": true}".formatted(last, last));

        Response response = book(client, room, last.minusDays(1), last.plusDays(2));

        assertThat(response.code()).isEqualTo("ROOM_UNAVAILABLE");
        assertThat(response.<List<String>>json("$.unavailableDates"))
                .containsExactly(last.toString(), last.plusDays(1).toString());
        assertThat(heldNights(room)).isZero();
    }

    @Test
    void idempotencyKeyIsPerClientAndPerRequest() {
        long room = openRoomType(5);
        String key = UUID.randomUUID().toString();
        String body = bookingJson(room, DAY, DAY.plusDays(1), "");
        long first = book(client, key, body).id();

        assertThat(book(client, key, body)).satisfies(r -> {
            assertThat(r.status()).isEqualTo(200);
            assertThat(r.id()).isEqualTo(first);
        });
        assertThat(book(client, key, bookingJson(room, DAY, DAY.plusDays(2), "")))
                .satisfies(r -> assertThat(r.status()).isEqualTo(422))
                .satisfies(r -> assertThat(r.code()).isEqualTo("IDEMPOTENCY_KEY_REUSED"));
        assertThat(book(UUID.randomUUID(), key, body).status()).isEqualTo(201);
    }

    @Test
    void sameClientCannotHoldSameStayTwice() {
        long room = openRoomType(5);
        LocalDate checkOut = DAY.plusDays(2);
        long held = book(client, room, DAY, checkOut).id();

        Response again = book(client, room, DAY, checkOut);

        assertThat(again.status()).isEqualTo(409);
        assertThat(again.code()).isEqualTo("BOOKING_ALREADY_HELD");
        assertThat(again.<Number>json("$.bookingId").longValue()).isEqualTo(held);
        assertThat(heldNights(room)).isEqualTo(2);
        assertThat(book(UUID.randomUUID(), room, DAY, checkOut).status()).as("khách khác").isEqualTo(201);
        assertThat(book(client, room, DAY, DAY.plusDays(3)).status()).as("ngày khác").isEqualTo(201);

        cancel(client, held);
        assertThat(book(client, room, DAY, checkOut).status()).as("đã hủy booking cũ").isEqualTo(201);
    }

    @Test
    void overdueHoldDoesNotBlockNewBooking() {
        long room = openRoomType(2);
        long overdue = book(client, room, DAY, DAY.plusDays(1)).id();
        jdbc.sql("UPDATE booking SET expires_at = now() - interval '1 second' WHERE id = ?").param(overdue).update();

        assertThat(book(client, room, DAY, DAY.plusDays(1)).status()).isEqualTo(201);
    }

    @Test
    void failedAttemptDoesNotConsumeIdempotencyKey() {
        long room = openRoomType(1);
        long blocker = book(UUID.randomUUID(), room, DAY, DAY.plusDays(1)).id();
        String key = UUID.randomUUID().toString();
        String body = bookingJson(room, DAY, DAY.plusDays(1), "");
        assertThat(book(client, key, body).status()).isEqualTo(409);

        jdbc.sql("UPDATE booking SET expires_at = now() - interval '3 minutes' WHERE id = ?").param(blocker).update();
        expiryJob.releaseExpired();

        assertThat(book(client, key, body).status()).isEqualTo(201);
    }

    @Test
    void otherClientsCannotSeeOrCancel() {
        long id = book(client, openRoomType(1), DAY, DAY.plusDays(1)).id();
        UUID stranger = UUID.randomUUID();

        assertThat(getBooking(stranger, id).status()).isEqualTo(404);
        assertThat(cancel(stranger, id).status()).isEqualTo(404);
        assertThat(getBooking(client, id).<String>json("$.status")).isEqualTo("PENDING");
    }

    @Test
    void cancelReleasesRoomOnce() {
        long room = openRoomType(1);
        long id = book(client, room, DAY, DAY.plusDays(2)).id();

        Response cancelled = cancel(client, id);

        assertThat(cancelled.<String>json("$.status")).isEqualTo("CANCELLED");
        assertThat(cancelled.<String>json("$.cancellation.by")).isEqualTo("CLIENT");
        assertThat(cancelled.<Object>json("$.expiresAt")).isNull();
        assertThat(heldNights(room)).isZero();
        assertThat(cancel(client, id).code()).isEqualTo("BOOKING_NOT_PENDING");
        assertThat(book(client, room, DAY, DAY.plusDays(2)).status()).isEqualTo(201);
    }

    @Test
    void expiredHoldIsReleasedBySystem() {
        long room = openRoomType(1);
        long expired = book(client, room, DAY, DAY.plusDays(2)).id();
        long active = book(client, room, DAY.plusDays(5), DAY.plusDays(6)).id();
        jdbc.sql("UPDATE booking SET expires_at = now() - interval '3 minutes' WHERE id = ?").param(expired).update();

        expiryJob.releaseExpired();

        assertThat(getBooking(client, expired).<String>json("$.cancellation.by")).isEqualTo("SYSTEM");
        assertThat(getBooking(client, active).<String>json("$.status")).isEqualTo("PENDING");
        assertThat(heldNights(room)).isEqualTo(1);
    }

    @Test
    void listsOwnBookingsByGroupWithCursor() {
        long room = openRoomType(5);
        List<Long> ids = List.of(1, 2, 3).stream().map(n -> book(client, room, DAY, DAY.plusDays(n)).id()).toList();
        cancel(client, ids.getFirst());
        book(UUID.randomUUID(), room, DAY, DAY.plusDays(1));

        Response first = send(get("/api/v1/bookings?group=UPCOMING&limit=1").with(asClient(client)), null);
        Response second = send(get("/api/v1/bookings?group=UPCOMING&limit=1&cursor=" + first.json("$.nextCursor"))
                .with(asClient(client)), null);
        Response cancelled = send(get("/api/v1/bookings?group=CANCELLED").with(asClient(client)), null);

        assertThat(first.<Integer>json("$.items[0].id")).isEqualTo(ids.get(2).intValue());
        assertThat(second.<Integer>json("$.items[0].id")).isEqualTo(ids.get(1).intValue());
        assertThat(second.<Object>json("$.nextCursor")).isNull();
        assertThat(cancelled.<List<Integer>>json("$.items[*].id")).containsExactly(ids.getFirst().intValue());
    }

    @ParameterizedTest
    @CsvSource(textBlock = """
            2 người lớn dùng vừa,    1, 2, 1, 201
            trẻ em dùng chỗ người lớn, 1, 1, 2, 201
            thừa người lớn,          1, 3, 0, 422
            thừa trẻ em,             1, 2, 2, 422
            hai phòng,               2, 4, 2, 201
            """)
    void checksCapacity(String name, int rooms, int adults, int children, int status) {
        String body = bookingJson(openRoomType(5), DAY, DAY.plusDays(1), "")
                .replace("\"rooms\": 1, \"adults\": 2, \"children\": 0",
                        "\"rooms\": %d, \"adults\": %d, \"children\": %d".formatted(rooms, adults, children));

        assertThat(book(client, UUID.randomUUID().toString(), body).status()).isEqualTo(status);
    }

    @Test
    void validatesInput() {
        long room = openRoomType(1);
        LocalDate today = StayPeriod.today(java.time.Clock.systemUTC());

        assertThat(book(client, room, today.minusDays(1), today).<String>json("$.errors[0].field")).isEqualTo("checkIn");
        assertThat(book(client, room, DAY, DAY).<String>json("$.errors[0].field")).isEqualTo("checkOut");
        assertThat(book(client, room, DAY, DAY.plusDays(31)).status()).isEqualTo(400);
        assertThat(book(client, UUID.randomUUID().toString(),
                        bookingJson(room, DAY, DAY.plusDays(1), "").replace("a@example.com", "sai"))
                .<String>json("$.errors[0].field")).isEqualTo("guest.email");
        assertThat(book(client, "ngắn", bookingJson(room, DAY, DAY.plusDays(1), "")).status()).isEqualTo(400);
        assertThat(send(post("/api/v1/bookings").with(asClient(client)), bookingJson(room, DAY, DAY.plusDays(1), ""))
                .<String>json("$.errors[0].field")).isEqualTo("Idempotency-Key");
        assertThat(book(client, UUID.randomUUID().toString(), "{hỏng").code()).isEqualTo("VALIDATION_ERROR");
    }

    @Test
    void unapprovedPropertyCannotBeBooked() {
        long room = openRoomType(1);
        jdbc.sql("""
                UPDATE property_ref SET status = 'PENDING_REVIEW'
                 WHERE property_id = (SELECT property_id FROM room_type_ref WHERE room_type_id = ?)
                """).param(room).update();

        assertThat(book(client, room, DAY, DAY.plusDays(1)).status()).isEqualTo(404);
    }

    @Test
    void requiresTokenAndPermission() {
        String body = bookingJson(openRoomType(1), DAY, DAY.plusDays(1), "");

        assertThat(send(post("/api/v1/bookings").header("Idempotency-Key", "12345678"), body))
                .satisfies(r -> assertThat(r.status()).isEqualTo(401))
                .satisfies(r -> assertThat(r.code()).isEqualTo("UNAUTHENTICATED"));
        assertThat(send(post("/api/v1/bookings").with(asSupplier(supplier)).header("Idempotency-Key", "12345678"), body))
                .satisfies(r -> assertThat(r.status()).isEqualTo(403))
                .satisfies(r -> assertThat(r.code()).isEqualTo("FORBIDDEN"));
    }
}
