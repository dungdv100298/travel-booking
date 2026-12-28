package vn.travelbook.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import vn.travelbook.catalog.util.Slugs;

/** PostgreSQL, Kafka và Redis thật. Mỗi test dùng supplier và thành phố riêng nên không ảnh hưởng nhau. */
@SpringBootTest(properties = "springdoc.api-docs.enabled=true")
@AutoConfigureMockMvc
@Testcontainers
class CatalogTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.7-alpine");

    @Container
    @ServiceConnection
    static final KafkaContainer KAFKA = new KafkaContainer("apache/kafka:4.3.2");

    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:8.12.2-alpine").withExposedPorts(6379);

    record WebCall(String authorization, String body) {}

    static final Queue<WebCall> WEB_CALLS = new ConcurrentLinkedQueue<>();

    /** Đóng vai route handler xóa cache của Next.js. */
    @DynamicPropertySource
    static void fakeWeb(DynamicPropertyRegistry registry) throws Exception {
        HttpServer web = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        web.createContext("/revalidate", exchange -> {
            // Next.js đóng kết nối khi client xin nâng cấp giao thức (HttpClient mặc định gửi Upgrade: h2c).
            if (exchange.getRequestHeaders().containsKey("Upgrade")) {
                exchange.close();
                return;
            }
            WEB_CALLS.add(new WebCall(
                    exchange.getRequestHeaders().getFirst("Authorization"),
                    new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
        });
        web.start();
        registry.add("CACHE_REDIS_URL", () -> "redis://%s:%d/0".formatted(REDIS.getHost(), REDIS.getMappedPort(6379)));
        registry.add("travelbook.web.revalidate-url", () -> "http://127.0.0.1:" + web.getAddress().getPort() + "/revalidate");
        registry.add("travelbook.web.revalidate-secret", () -> "bi-mat-thu-nghiem");
    }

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

        int version() {
            return json("$.version");
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcClient jdbc;

    final UUID supplier = UUID.randomUUID();
    final String city = "Thành phố " + supplier.toString().substring(0, 8);

    @Test
    void apiDocsListQueryFieldsAndHideTokenDetails() throws Exception {
        String docs = mvc.perform(get("/v3/api-docs")).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(JsonPath.<List<String>>read(docs, "$.paths['/api/v1/properties'].get.parameters[*].name"))
                .contains("city", "minPrice", "sort", "page");
        assertThat(JsonPath.<List<String>>read(docs, "$.paths['/api/v1/supplier/properties'].get.parameters[*].name"))
                .containsExactlyInAnyOrder("status", "cursor", "limit");
    }

    @Test
    void listingGoesLiveOnlyAfterApproval() {
        long id = create("Khách sạn Sen Vàng");
        addRoomType(id, 900_000);
        addRoomType(id, 700_000);
        assertThat(publicSearch("city=" + city).<Integer>json("$.totalItems")).isZero();

        Response submitted = submit(supplier, id);
        assertThat(submitted.<String>json("$.status")).isEqualTo("PENDING_REVIEW");
        assertThat(send(get("/api/v1/properties/" + id), null).status()).isEqualTo(404);

        assertThat(approve(id, submitted.version()).<String>json("$.status")).isEqualTo("APPROVED");
        Response detail = send(get("/api/v1/properties/" + submitted.<String>json("$.slug")), null);
        assertThat(detail.<Integer>json("$.priceFrom")).isEqualTo(700_000);
        assertThat(detail.<List<?>>json("$.roomTypes")).hasSize(2);
        assertThat(detail.<String>json("$.amenities[0].name")).isEqualTo("Wifi miễn phí");
        assertThat(detail.body()).doesNotContain("supplierId", "totalRooms", "version");
        assertThat(jdbc.sql("SELECT action FROM property_review_log WHERE property_id = ? ORDER BY id")
                .param(id).query(String.class).list()).containsExactly("SUBMITTED", "APPROVED");
    }

    @Test
    void searchIgnoresVietnameseMarksAndFilters() {
        long hotel = createLive("Khách sạn Đồi Thông", 1_000_000);
        long villa = createLive("Biệt thự Hoa Đào", 3_000_000);
        update(supplier, villa, propertyJson("Biệt thự Hoa Đào", city, 5, null).replace("HOTEL", "VILLA"));
        String unmarked = Slugs.slugify(city);

        assertThat(ids(publicSearch("city=" + unmarked + "&sort=PRICE_DESC"))).containsExactly((int) villa, (int) hotel);
        assertThat(ids(publicSearch("city=" + unmarked.replace('-', ' ').toUpperCase() + "&q=doi thong"))).containsExactly((int) hotel);
        assertThat(ids(publicSearch("city=" + unmarked + "&type=VILLA&type=RESORT"))).containsExactly((int) villa);
        assertThat(ids(publicSearch("city=" + unmarked + "&maxPrice=2000000&amenities=WIFI,POOL"))).containsExactly((int) hotel);
        assertThat(ids(publicSearch("city=" + unmarked + "&amenities=SPA"))).isEmpty();
        Response page = publicSearch("city=" + unmarked + "&size=1&page=2&sort=PRICE_ASC");
        assertThat(ids(page)).containsExactly((int) villa);
        assertThat(page.<Integer>json("$.totalPages")).isEqualTo(2);
        assertThat(publicSearch("size=51").<String>json("$.errors[0].field")).isEqualTo("size");
        assertThat(send(get("/api/v1/locations").param("q", unmarked), null).<Integer>json("$[0].propertyCount")).isEqualTo(2);
    }

    @Test
    void searchPageIsCachedButOtherReadsStayFresh() {
        long id = createLive("Tên trong cache", 500_000);
        String cached = "city=" + Slugs.slugify(city) + "&size=12";
        Response first = publicSearch(cached);
        assertThat(ids(first)).containsExactly((int) id);

        update(supplier, id, propertyJson("Tên mới", city, 5, null));

        assertThat(publicSearch(cached).body()).isEqualTo(first.body());
        assertThat(ids(publicSearch(cached + "&minPrice=1"))).isEmpty();
        assertThat(send(get("/api/v1/properties/" + id), null).status()).isEqualTo(404);
    }

    @Test
    void submitListsEveryMissingCondition() {
        String body = propertyJson("Nhà nháp", city, 0, null)
                .replaceFirst("\"description\": \"[^\"]*\"", "\"description\": \"Ngắn\"")
                .replace("21.03", "null").replace("105.84", "null");
        long id = send(post("/api/v1/supplier/properties").with(asSupplier(supplier)), body).id();

        Response response = submit(supplier, id);

        assertThat(response.status()).isEqualTo(422);
        assertThat(response.<List<String>>json("$.errors[*].field"))
                .containsExactly("images", "description", "location", "roomTypes");
    }

    @Test
    void renamingLiveListingNeedsReviewAgain() {
        long id = createLive("Tên cũ", 500_000);

        Response description = update(supplier, id, propertyJson("Tên cũ", city, 6, null));
        assertThat(description.<String>json("$.status")).isEqualTo("APPROVED");

        Response renamed = update(supplier, id, propertyJson("Tên mới", city, 6, null));
        assertThat(renamed.<String>json("$.status")).isEqualTo("PENDING_REVIEW");
        assertThat(send(get("/api/v1/properties/" + id), null).status()).isEqualTo(404);

        Response incomplete = update(supplier, id, propertyJson("Tên mới", city, 2, null));
        assertThat(incomplete.code()).isEqualTo("PROPERTY_INCOMPLETE");
        assertThat(send(get("/api/v1/supplier/properties/" + id).with(asSupplier(supplier)), null).<List<?>>json("$.images")).hasSize(6);
    }

    @Test
    void rejectedListingShowsReasonAndCanBeResubmitted() {
        long id = create("Chờ sửa");
        addRoomType(id, 500_000);
        int version = submit(supplier, id).version();

        assertThat(decide(id, "reject", "{\"version\": %d, \"reason\": \"ngắn\"}".formatted(version)).status()).isEqualTo(400);
        Response rejected = decide(id, "reject", "{\"version\": %d, \"reason\": \"Ảnh bìa bị mờ, cần chụp lại\"}".formatted(version));

        assertThat(rejected.<String>json("$.rejectionReason")).isEqualTo("Ảnh bìa bị mờ, cần chụp lại");
        Response resubmitted = submit(supplier, id);
        assertThat(resubmitted.<String>json("$.status")).isEqualTo("PENDING_REVIEW");
        assertThat(resubmitted.<Object>json("$.rejectionReason")).isNull();
    }

    @Test
    void otherSupplierCannotTouchListing() {
        long id = create("Của tôi");
        long room = addRoomType(id, 500_000);
        UUID stranger = UUID.randomUUID();
        String property = propertyJson("Bị chiếm", city, 5, 0);
        String roomType = roomTypeJson(1_000, 0);

        assertThat(send(get("/api/v1/supplier/properties/" + id).with(asSupplier(stranger)), null).status()).isEqualTo(404);
        assertThat(send(put("/api/v1/supplier/properties/" + id).with(asSupplier(stranger)), property).status()).isEqualTo(404);
        assertThat(submit(stranger, id).status()).isEqualTo(404);
        assertThat(send(post("/api/v1/supplier/properties/%d/room-types".formatted(id)).with(asSupplier(stranger)), roomType).status())
                .isEqualTo(404);
        assertThat(send(put("/api/v1/supplier/properties/%d/room-types/%d".formatted(id, room)).with(asSupplier(stranger)), roomType).status())
                .isEqualTo(404);
        // Loại phòng thuộc property khác, dù cùng chủ, cũng không sửa được qua đường dẫn sai.
        long other = create("Nhà thứ hai");
        assertThat(send(put("/api/v1/supplier/properties/%d/room-types/%d".formatted(other, room)).with(asSupplier(supplier)), roomType).status())
                .isEqualTo(404);
        assertThat(send(get("/api/v1/supplier/properties").with(asSupplier(stranger)), null).<List<?>>json("$.items")).isEmpty();
        assertThat(jdbc.sql("SELECT name FROM property WHERE id = ?").param(id).query(String.class).single()).isEqualTo("Của tôi");
    }

    @Test
    void permissionsAreCheckedInTheService() {
        long id = create("Quyền");

        assertThat(send(get("/api/v1/admin/properties").with(asSupplier(supplier)), null).status()).isEqualTo(403);
        assertThat(send(post("/api/v1/supplier/properties").with(asStaff()), propertyJson("X y z", city, 5, null)).status()).isEqualTo(403);
        assertThat(send(get("/api/v1/supplier/properties/" + id), null).code()).isEqualTo("UNAUTHENTICATED");
    }

    @Test
    void concurrentEditsKeepOneWinner() throws Exception {
        long id = create("Sửa cùng lúc");
        List<Callable<Response>> edits = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            String body = propertyJson("Phiên bản " + i, city, 5, 0);
            edits.add(() -> send(put("/api/v1/supplier/properties/" + id).with(asSupplier(supplier)), body));
        }

        List<Response> responses = race(edits);

        assertThat(responses).filteredOn(r -> r.status() == 200).hasSize(1);
        assertThat(responses).filteredOn(r -> r.status() != 200).hasSize(11).allMatch(r -> r.code().equals("VERSION_CONFLICT"));
    }

    @Test
    void onlyOneStaffDecisionWins() throws Exception {
        long id = create("Hai staff");
        addRoomType(id, 500_000);
        int version = submit(supplier, id).version();
        List<Callable<Response>> decisions = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            decisions.add(i % 2 == 0
                    ? () -> approve(id, version)
                    : () -> decide(id, "reject", "{\"version\": %d, \"reason\": \"Thông tin chưa đúng\"}".formatted(version)));
        }

        List<Response> responses = race(decisions);

        assertThat(responses).filteredOn(r -> r.status() == 200).hasSize(1);
        assertThat(responses).filteredOn(r -> r.status() == 409).hasSize(9).allMatch(r -> r.code().equals("INVALID_STATUS"));
        assertThat(jdbc.sql("SELECT count(*) FROM property_review_log WHERE property_id = ? AND action <> 'SUBMITTED'")
                .param(id).query(Long.class).single()).isEqualTo(1);
    }

    @Test
    void staffCannotApproveContentTheyHaveNotSeen() {
        long id = create("Sửa sau khi gửi");
        addRoomType(id, 500_000);
        int seen = submit(supplier, id).version();
        update(supplier, id, propertyJson("Nội dung khác", city, 5, null));

        assertThat(approve(id, seen).code()).isEqualTo("VERSION_CONFLICT");
    }

    @Test
    void sameNameGetsDifferentSlug() {
        String name = "Trùng tên " + supplier;
        long first = create(name);
        long second = create(name);

        assertThat(jdbc.sql("SELECT count(DISTINCT slug) FROM property WHERE id IN (?, ?)").params(first, second)
                .query(Long.class).single()).isEqualTo(2);
        assertThat(send(post("/api/v1/supplier/properties").with(asSupplier(supplier)), propertyJson("1900", city, 5, null))
                .<String>json("$.slug")).startsWith("cho-o-1900");
    }

    @Test
    void validatesInput() {
        String valid = propertyJson("Hợp lệ", city, 1, null);

        assertThat(createRaw(valid.replace("https://", "javascript:")).<String>json("$.errors[0].field")).isEqualTo("images[0].url");
        assertThat(createRaw(valid.replace("WIFI", "KHONG_CO")).<String>json("$.errors[0].message")).contains("KHONG_CO");
        assertThat(createRaw(valid.replace("14:00", "25:00")).<String>json("$.errors[0].field")).isEqualTo("checkInTime");
        assertThat(createRaw(valid.replace("HOTEL", "CASTLE")).code()).isEqualTo("VALIDATION_ERROR");
        assertThat(createRaw(valid.replace(city, " ")).<String>json("$.errors[0].field")).isEqualTo("address.city");
    }

    @Test
    void reviewLogIsAppendOnly() {
        long id = createLive("Audit", 500_000);

        assertThatThrownBy(() -> jdbc.sql("UPDATE property_review_log SET reason = 'x' WHERE property_id = ?").param(id).update())
                .hasMessageContaining("chỉ được thêm dòng");
        assertThatThrownBy(() -> jdbc.sql("DELETE FROM property_review_log WHERE property_id = ?").param(id).update())
                .hasMessageContaining("chỉ được thêm dòng");
    }

    @Test
    void changesClearWebCacheThroughKafka() {
        long id = createLive("Xóa cache", 500_000);

        await().atMost(Duration.ofSeconds(20)).untilAsserted(() -> assertThat(WEB_CALLS)
                .contains(new WebCall("Bearer bi-mat-thu-nghiem", "{\"tags\":[\"property:" + id + "\"]}")));
    }

    private long createLive(String name, long price) {
        long id = create(name);
        addRoomType(id, price);
        assertThat(approve(id, submit(supplier, id).version()).status()).isEqualTo(200);
        return id;
    }

    private long create(String name) {
        Response response = createRaw(propertyJson(name, city, 5, null));
        assertThat(response.status()).as(response.body()).isEqualTo(201);
        return response.id();
    }

    private Response createRaw(String body) {
        return send(post("/api/v1/supplier/properties").with(asSupplier(supplier)), body);
    }

    private long addRoomType(long propertyId, long price) {
        Response response = send(
                post("/api/v1/supplier/properties/%d/room-types".formatted(propertyId)).with(asSupplier(supplier)),
                roomTypeJson(price, null));
        assertThat(response.status()).as(response.body()).isEqualTo(201);
        return response.id();
    }

    /** Sửa với version hiện tại. */
    private Response update(UUID user, long id, String body) {
        int version = send(get("/api/v1/supplier/properties/" + id).with(asSupplier(user)), null).version();
        return send(put("/api/v1/supplier/properties/" + id).with(asSupplier(user)),
                body.replaceFirst("\\{", "{\"version\": " + version + ","));
    }

    private Response submit(UUID user, long id) {
        return send(post("/api/v1/supplier/properties/%d/submit".formatted(id)).with(asSupplier(user)), null);
    }

    private Response approve(long id, int version) {
        return decide(id, "approve", "{\"version\": " + version + "}");
    }

    private Response decide(long id, String action, String body) {
        return send(post("/api/v1/admin/properties/%d/%s".formatted(id, action)).with(asStaff()), body);
    }

    private Response publicSearch(String query) {
        return send(get("/api/v1/properties?" + query), null);
    }

    private static List<Integer> ids(Response response) {
        return response.json("$.items[*].id");
    }

    private static String propertyJson(String name, String city, int images, Integer version) {
        List<String> urls = new ArrayList<>();
        for (int i = 0; i < images; i++) {
            urls.add("{\"url\": \"https://example.com/%d.jpg\"}".formatted(i));
        }
        return """
                {%s"name": "%s", "type": "HOTEL", "starRating": 4, "shortDescription": "Mô tả ngắn",
                 "description": "%s", "address": {"street": "1 Tràng Tiền", "district": "Hoàn Kiếm", "city": "%s"},
                 "latitude": 21.03, "longitude": 105.84, "images": [%s], "amenities": ["WIFI", "POOL"],
                 "checkInTime": "14:00", "checkOutTime": "12:00", "cancellationPolicy": "FLEXIBLE",
                 "confirmationMode": "INSTANT"}
                """.formatted(
                        version == null ? "" : "\"version\": " + version + ", ", name, "Mô tả đầy đủ. ".repeat(10), city,
                        String.join(", ", urls));
    }

    private static String roomTypeJson(long price, Integer version) {
        return """
                {%s"name": "Deluxe", "bedType": "1 giường King", "maxAdults": 2, "maxChildren": 1, "totalRooms": 3,
                 "basePrice": %d}
                """.formatted(version == null ? "" : "\"version\": " + version + ", ", price);
    }

    private static RequestPostProcessor asSupplier(UUID user) {
        return as(user, "property:write");
    }

    private static RequestPostProcessor asStaff() {
        return as(UUID.randomUUID(), "property:review");
    }

    private static RequestPostProcessor as(UUID user, String permission) {
        return jwt().jwt(token -> token.subject(user.toString()).claim("name", "Người dùng thử"))
                .authorities(new SimpleGrantedAuthority(permission));
    }

    private Response send(MockHttpServletRequestBuilder request, String body) {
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

    private static List<Response> race(List<Callable<Response>> tasks) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(tasks.size())) {
            List<Future<Response>> futures = tasks.stream()
                    .map(task -> pool.submit(() -> {
                        start.await();
                        return task.call();
                    }))
                    .toList();
            start.countDown();
            List<Response> results = new ArrayList<>();
            for (Future<Response> future : futures) {
                results.add(future.get());
            }
            return results;
        }
    }
}
