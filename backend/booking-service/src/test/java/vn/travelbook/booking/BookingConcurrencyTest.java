package vn.travelbook.booking;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.locks.LockSupport;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import vn.travelbook.booking.job.HoldExpiryJob;

class BookingConcurrencyTest extends IntegrationTest {

    @Autowired
    HoldExpiryJob expiryJob;

    @Test
    void hundredClientsRaceForTheLastRoom() throws Exception {
        long room = openRoomType(1);

        List<Response> responses = race(100, repeat(100, i -> book(UUID.randomUUID(), room, DAY, DAY.plusDays(3))));

        assertThat(count(responses)).isEqualTo(Map.of(201, 1L, 409, 99L));
        assertThat(responses).filteredOn(r -> r.status() == 409).allMatch(r -> r.code().equals("ROOM_UNAVAILABLE"));
        assertThat(heldNights(room)).isEqualTo(3);
        assertThat(jdbc.sql("SELECT count(*) FROM booking WHERE room_type_id = ?").param(room).query(Long.class).single())
                .isEqualTo(1);
    }

    @Test
    void overlappingStaysNeverOversellAnyNight() throws Exception {
        int rooms = 3;
        long room = openRoomType(rooms);
        Random random = new Random(42);
        record Stay(LocalDate checkIn, LocalDate checkOut) {}
        List<Stay> stays = IntStream.range(0, 300)
                .mapToObj(i -> {
                    LocalDate checkIn = DAY.plusDays(random.nextInt(10));
                    return new Stay(checkIn, checkIn.plusDays(1 + random.nextInt(5)));
                })
                .toList();

        List<Response> responses =
                race(60, repeat(300, i -> book(UUID.randomUUID(), room, stays.get(i).checkIn(), stays.get(i).checkOut())));

        // Chỉ có thành công hoặc hết phòng: không deadlock (503), không lỗi 500.
        assertThat(count(responses).keySet()).containsExactlyInAnyOrder(201, 409);
        Map<LocalDate, Long> bookedPerNight = IntStream.range(0, 300)
                .filter(i -> responses.get(i).status() == 201)
                .boxed()
                .flatMap(i -> stays.get(i).checkIn().datesUntil(stays.get(i).checkOut()))
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        assertThat(bookedPerNight.values()).allMatch(n -> n <= rooms);
        for (int n = 0; n < 20; n++) {
            LocalDate date = DAY.plusDays(n);
            assertThat(held(room, date)).as("đêm %s", date).isEqualTo(bookedPerNight.getOrDefault(date, 0L).intValue());
        }
    }

    @Test
    void sameIdempotencyKeyCreatesOneBooking() throws Exception {
        // Còn đúng một phòng: request đến sau phải nhận lại booking cũ, không phải lỗi hết phòng.
        long room = openRoomType(1);
        String key = UUID.randomUUID().toString();
        String body = bookingJson(room, DAY, DAY.plusDays(2), "");

        List<Response> responses = race(30, repeat(30, i -> book(client, key, body)));

        assertThat(count(responses)).isEqualTo(Map.of(201, 1L, 200, 29L));
        assertThat(responses.stream().map(Response::id).distinct()).hasSize(1);
        assertThat(heldNights(room)).isEqualTo(2);
    }

    @Test
    void sameIdempotencyKeyWithRoomsLeftHoldsOnlyOnce() throws Exception {
        long room = openRoomType(5);
        String key = UUID.randomUUID().toString();
        String body = bookingJson(room, DAY, DAY.plusDays(1), "");

        List<Response> responses = race(30, repeat(30, i -> book(client, key, body)));

        assertThat(count(responses)).isEqualTo(Map.of(201, 1L, 200, 29L));
        assertThat(heldNights(room)).isEqualTo(1);
    }

    @Test
    void manyTabsOfOneClientHoldOnlyOnce() throws Exception {
        long room = openRoomType(5);

        List<Response> responses = race(30, repeat(30, i -> book(client, room, DAY, DAY.plusDays(2))));

        assertThat(count(responses)).isEqualTo(Map.of(201, 1L, 409, 29L));
        assertThat(responses).filteredOn(r -> r.status() == 409).allMatch(r -> r.code().equals("BOOKING_ALREADY_HELD"));
        assertThat(heldNights(room)).isEqualTo(2);
    }

    @Test
    void expiryRacingWithCancelReleasesRoomOnce() throws Exception {
        long room = openRoomType(2);
        long neighbour = book(UUID.randomUUID(), room, DAY, DAY.plusDays(2)).id();
        Random random = new Random(7);
        int clientWins = 0;
        for (int i = 0; i < 40; i++) {
            long booking = book(client, room, DAY, DAY.plusDays(2)).id();
            expire(booking);

            // Job chạy lệch vài mili giây để cả hai bên đều có lượt thắng.
            long delay = random.nextLong(6_000_000);
            List<Integer> results = race(3, List.of(
                    () -> cancel(client, booking).status(),
                    () -> runExpiry(delay),
                    () -> runExpiry(delay)));

            assertThat(results.getFirst()).isIn(200, 409);
            clientWins += results.getFirst() == 200 ? 1 : 0;
            // Nhả hai lần sẽ làm mất phòng đang giữ của booking bên cạnh.
            assertThat(heldNights(room)).isEqualTo(2);
            assertThat(jdbc.sql("SELECT count(*) FROM booking_status_history WHERE booking_id = ? AND status = 'CANCELLED'")
                            .param(booking).query(Long.class).single())
                    .isEqualTo(1);
        }
        assertThat(clientWins).as("cả hai bên phải từng thắng thì cuộc đua mới có ý nghĩa").isBetween(1, 39);
        assertThat(getBooking(client, neighbour).status()).isEqualTo(404);
    }

    @Test
    void supplierReducingRoomsWhileClientsBook() throws Exception {
        long room = openRoomType(10);
        List<Callable<Response>> tasks = new ArrayList<>(repeat(40, i -> book(UUID.randomUUID(), room, DAY, DAY.plusDays(2))));
        for (int total = 9; total >= 0; total--) {
            String body = "{\"from\": \"%s\", \"to\": \"%s\", \"totalRooms\": %d}".formatted(DAY, DAY.plusDays(5), total);
            tasks.add(tasks.size() / 2, () -> updateInventory(supplier, room, body));
        }

        List<Response> responses = race(50, tasks);

        assertThat(responses).allMatch(r -> List.of(200, 201, 409).contains(r.status()));
        assertThat(jdbc.sql("SELECT count(*) FROM room_inventory WHERE room_type_id = ? AND held > total")
                        .param(room).query(Long.class).single())
                .isZero();
        long bookings = responses.stream().filter(r -> r.status() == 201).count();
        assertThat(heldNights(room)).isEqualTo((int) bookings * 2);
    }

    private int runExpiry(long delayNanos) {
        LockSupport.parkNanos(delayNanos);
        expiryJob.releaseExpired();
        return 0;
    }

    private void expire(long bookingId) {
        jdbc.sql("UPDATE booking SET expires_at = now() - interval '3 minutes' WHERE id = ?").param(bookingId).update();
    }

    private int held(long room, LocalDate date) {
        return jdbc.sql("SELECT held FROM room_inventory WHERE room_type_id = ? AND stay_date = ?")
                .params(room, date).query(Integer.class).single();
    }

    private static List<Callable<Response>> repeat(int times, Function<Integer, Response> task) {
        return IntStream.range(0, times).<Callable<Response>>mapToObj(i -> () -> task.apply(i)).toList();
    }

    private static Map<Integer, Long> count(List<Response> responses) {
        return responses.stream().collect(Collectors.groupingBy(Response::status, Collectors.counting()));
    }
}
