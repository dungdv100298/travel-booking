package vn.travelbook.payment;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.web.util.UriComponentsBuilder;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.travelbook.payment.gateway.PaymentGateway;
import vn.travelbook.payment.gateway.Signatures;
import vn.travelbook.payment.service.RefundService;

/** PostgreSQL và Kafka thật; booking-service là server HTTP giả. Job hoàn tiền chỉ chạy khi test gọi. */
@SpringBootTest(properties = {
    "travelbook.payment.refund-interval=1h",
    "travelbook.payment.simulator.enabled=true",
    "travelbook.payment.simulator.public-url=http://cong-gia-lap",
    "travelbook.payment.simulator.secret=" + IntegrationTest.SECRET
})
@AutoConfigureMockMvc
abstract class IntegrationTest {

    static final String SECRET = "khoa-cho-test";
    static final long AMOUNT = 1_955_000;

    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.7-alpine");

    @ServiceConnection
    static final KafkaContainer KAFKA = new KafkaContainer("apache/kafka:4.3.2");

    private static final AtomicLong IDS = new AtomicLong(1000);

    /** Booking theo id, và header Authorization của lần hỏi gần nhất. */
    private static final Map<Long, String> BOOKINGS = new ConcurrentHashMap<>();
    static final Map<Long, String> BOOKING_TOKENS = new ConcurrentHashMap<>();

    /** Query string của các lần cổng giả lập gọi IPN. */
    static final List<String> IPN_CALLS = new java.util.concurrent.CopyOnWriteArrayList<>();

    static final HttpServer SERVER;

    static {
        POSTGRES.start();
        KAFKA.start();
        try {
            SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
        SERVER.createContext("/api/v1/bookings/", exchange -> {
            long id = Long.parseLong(exchange.getRequestURI().getPath().replaceAll(".*/", ""));
            BOOKING_TOKENS.put(id, String.valueOf(exchange.getRequestHeaders().getFirst("Authorization")));
            String booking = BOOKINGS.get(id);
            reply(exchange, booking == null ? 404 : booking.equals("LỖI") ? 500 : 200, booking == null ? "{}" : booking);
        });
        SERVER.createContext("/ipn", exchange -> {
            IPN_CALLS.add(exchange.getRequestURI().getQuery());
            reply(exchange, 200, "{\"RspCode\": \"00\", \"Message\": \"Confirm Success\"}");
        });
        SERVER.start();
    }

    private static void reply(com.sun.net.httpserver.HttpExchange exchange, int status, String json)
            throws java.io.IOException {
        byte[] body = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, body.length);
        exchange.getResponseBody().write(body);
        exchange.close();
    }

    @DynamicPropertySource
    static void urls(DynamicPropertyRegistry registry) {
        String url = "http://127.0.0.1:" + SERVER.getAddress().getPort();
        registry.add("travelbook.booking.url", () -> url);
        registry.add("travelbook.payment.simulator.ipn-url", () -> url + "/ipn");
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    RefundService refundService;

    @MockitoSpyBean
    PaymentGateway gateway;

    final UUID client = UUID.randomUUID();

    record Response(int status, String body) {
        <T> T json(String path) {
            return JsonPath.read(body, path);
        }

        String code() {
            return json("$.code");
        }
    }

    static long booking(String status, String confirmationMode, Instant expiresAt) {
        long id = IDS.incrementAndGet();
        BOOKINGS.put(id, """
                {"id": %d, "code": "TBK-2027-%08d", "status": "%s", "confirmationMode": "%s", "totalAmount": %d,
                 "expiresAt": %s, "guest": {"fullName": "An"}}
                """.formatted(id, id, status, confirmationMode, AMOUNT, expiresAt == null ? null : "\"" + expiresAt + "\""));
        return id;
    }

    static long pendingBooking() {
        return booking("PENDING", "INSTANT", Instant.now().plusSeconds(900));
    }

    static long brokenBooking() {
        long id = IDS.incrementAndGet();
        BOOKINGS.put(id, "LỖI");
        return id;
    }

    static RequestPostProcessor as(UUID user) {
        return jwt().jwt(token -> token.subject(user.toString()).tokenValue("token-cua-khach"))
                .authorities(new SimpleGrantedAuthority("booking:create"));
    }

    Response pay(UUID user, long bookingId, String key) {
        return send(post("/api/v1/payments").with(as(user)).header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"bookingId\": %d, \"method\": \"SIMULATOR\"}".formatted(bookingId)));
    }

    /** Tạo một lần trả và lấy mã đơn đã gửi sang cổng. */
    String startAttempt(long bookingId) {
        return txnRef(pay(client, bookingId, UUID.randomUUID().toString()));
    }

    static String txnRef(Response payment) {
        return UriComponentsBuilder.fromUri(URI.create(payment.json("$.redirectUrl"))).build().getQueryParams().getFirst("txnRef");
    }

    static Map<String, String> notice(String txnRef, long amount, String result) {
        return Map.of("txnRef", txnRef, "amount", Long.toString(amount), "gatewayTxnId", "GD" + txnRef, "result", result);
    }

    /** Cổng thanh toán gọi webhook; trả về RspCode. */
    String notifyWith(Map<String, String> params, String signature) {
        MockHttpServletRequestBuilder request = get("/api/v1/payments/webhooks/simulator").param("signature", signature);
        params.forEach(request::param);
        Response response = send(request);
        if (response.status() != 200) {
            throw new IllegalStateException(response.toString());
        }
        return response.json("$.RspCode");
    }

    String notifyPaid(String txnRef) {
        Map<String, String> params = notice(txnRef, AMOUNT, "SUCCESS");
        return notifyWith(params, Signatures.sign(params, SECRET));
    }

    String notifyFailed(String txnRef) {
        Map<String, String> params = notice(txnRef, AMOUNT, "FAILED");
        return notifyWith(params, Signatures.sign(params, SECRET));
    }

    Response getPayment(UUID user, long bookingId) {
        return send(get("/api/v1/payments").param("bookingId", Long.toString(bookingId)).with(as(user)));
    }

    /** Số event của một booking đã ghi vào outbox. */
    long events(long bookingId, String type) {
        return jdbc.sql("SELECT count(*) FROM outbox WHERE topic = 'payment.events' AND message_key = ? AND event_type = ?")
                .params(Long.toString(bookingId), type)
                .query(Long.class)
                .single();
    }

    Response send(MockHttpServletRequestBuilder request) {
        try {
            MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
            return new Response(response.getStatus(), response.getContentAsString(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
