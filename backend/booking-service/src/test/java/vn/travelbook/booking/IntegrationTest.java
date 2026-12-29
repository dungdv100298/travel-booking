package vn.travelbook.booking;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.jayway.jsonpath.JsonPath;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.travelbook.booking.model.StayPeriod;
import vn.travelbook.booking.repository.CatalogRefs;
import vn.travelbook.booking.repository.CatalogRefs.PropertyRef;
import vn.travelbook.booking.repository.CatalogRefs.RoomTypeRef;

/** PostgreSQL 18 và Kafka thật, dùng chung cho mọi test; mỗi test tự tạo property và loại phòng riêng. */
@SpringBootTest(properties = "travelbook.booking.expiry-interval=1h")
@AutoConfigureMockMvc
abstract class IntegrationTest {

    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.7-alpine");

    @ServiceConnection
    static final KafkaContainer KAFKA = new KafkaContainer("apache/kafka:4.3.2");

    static {
        POSTGRES.start();
        KAFKA.start();
    }

    private static final AtomicLong IDS = new AtomicLong(1000);

    static final LocalDate DAY = StayPeriod.today(Clock.systemUTC()).plusDays(30);

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    CatalogRefs refs;

    final UUID supplier = UUID.randomUUID();
    final UUID client = UUID.randomUUID();

    record Response(int status, String body) {
        <T> T json(String path) {
            return JsonPath.read(body, path);
        }

        String code() {
            return json("$.code");
        }

        long id() {
            return this.<Number>json("$.id").longValue();
        }
    }

    static long nextId() {
        return IDS.incrementAndGet();
    }

    static PropertyRef property(long id, long version, UUID supplier, String status) {
        return new PropertyRef(
                id, version, supplier, status, "cho-o-" + id, "Chỗ ở " + id, "HOTEL", 4, "1 Tràng Tiền, Hà Nội", "Hà Nội",
                null, "14:00", "12:00", "FLEXIBLE", "INSTANT");
    }

    /** Loại phòng 2 người lớn, 1 trẻ em, giá gốc 850.000 một đêm. */
    long roomType(int totalRooms) {
        long propertyId = nextId();
        long roomTypeId = nextId();
        refs.save(property(propertyId, 0, supplier, "APPROVED"));
        refs.save(new RoomTypeRef(roomTypeId, 0, propertyId, "Deluxe", 2, 1, totalRooms, 850_000, true));
        return roomTypeId;
    }

    /** Loại phòng đã mở bán 20 đêm kể từ {@link #DAY}. */
    long openRoomType(int totalRooms) {
        long roomTypeId = roomType(totalRooms);
        open(roomTypeId, DAY, 20, totalRooms, 850_000);
        return roomTypeId;
    }

    void open(long roomTypeId, LocalDate from, int nights, int total, long price) {
        jdbc.sql("""
                INSERT INTO room_inventory (room_type_id, stay_date, total, price)
                SELECT :id, CAST(:from AS date) + n, :total, :price FROM generate_series(0, :nights - 1) n
                """)
                .param("id", roomTypeId)
                .param("from", from)
                .param("nights", nights)
                .param("total", total)
                .param("price", price)
                .update();
    }

    static RequestPostProcessor as(UUID user, String... permissions) {
        SimpleGrantedAuthority[] authorities = new SimpleGrantedAuthority[permissions.length];
        for (int i = 0; i < permissions.length; i++) {
            authorities[i] = new SimpleGrantedAuthority(permissions[i]);
        }
        return jwt().jwt(token -> token.subject(user.toString()).claim("name", "Người dùng")).authorities(authorities);
    }

    static RequestPostProcessor asClient(UUID user) {
        return as(user, "booking:create");
    }

    static RequestPostProcessor asSupplier(UUID user) {
        return as(user, "inventory:write");
    }

    static String bookingJson(long roomTypeId, LocalDate checkIn, LocalDate checkOut, String extra) {
        return """
                {"roomTypeId": %d, "checkIn": "%s", "checkOut": "%s", "rooms": 1, "adults": 2, "children": 0,
                 "guest": {"fullName": "Nguyễn Văn A", "email": "a@example.com", "phone": "0912 345 678"}%s}
                """.formatted(roomTypeId, checkIn, checkOut, extra);
    }

    Response book(UUID user, String key, String body) {
        return send(post("/api/v1/bookings").with(asClient(user)).header("Idempotency-Key", key), body);
    }

    Response book(UUID user, long roomTypeId, LocalDate checkIn, LocalDate checkOut) {
        return book(user, UUID.randomUUID().toString(), bookingJson(roomTypeId, checkIn, checkOut, ""));
    }

    Response cancel(UUID user, long bookingId) {
        return send(post("/api/v1/bookings/{id}/cancel", bookingId).with(asClient(user)), "{\"reason\": \"Đổi kế hoạch\"}");
    }

    Response getBooking(UUID user, long bookingId) {
        return send(get("/api/v1/bookings/{id}", bookingId).with(asClient(user)), null);
    }

    Response updateInventory(UUID user, long roomTypeId, String body) {
        return send(put("/api/v1/supplier/room-types/{id}/inventory", roomTypeId).with(asSupplier(user)), body);
    }

    Response send(MockHttpServletRequestBuilder request, String body) {
        try {
            if (body != null) {
                request.contentType(MediaType.APPLICATION_JSON).content(body);
            }
            MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
            return new Response(response.getStatus(), response.getContentAsString(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Tổng số phòng đang giữ của mọi đêm. */
    int heldNights(long roomTypeId) {
        return jdbc.sql("SELECT coalesce(sum(held), 0) FROM room_inventory WHERE room_type_id = ?")
                .param(roomTypeId)
                .query(Integer.class)
                .single();
    }

    int bookedNights(long roomTypeId) {
        return jdbc.sql("SELECT coalesce(sum(booked), 0) FROM room_inventory WHERE room_type_id = ?")
                .param(roomTypeId)
                .query(Integer.class)
                .single();
    }

    /** Chạy các việc đồng thời: mọi luồng cùng chờ rồi xuất phát một lúc. */
    static <T> List<T> race(int threads, List<Callable<T>> tasks) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(threads)) {
            List<Future<T>> futures = new ArrayList<>();
            for (Callable<T> task : tasks) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return task.call();
                }));
            }
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get(60, TimeUnit.SECONDS));
            }
            return results;
        }
    }
}
