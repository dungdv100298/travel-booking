package vn.travelbook.gateway;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

/** Trang Swagger ở profile dev; server giả trả lại đường dẫn mà nó nhận được. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class SwaggerTest {

    @DynamicPropertySource
    static void backends(DynamicPropertyRegistry registry) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            byte[] body = "{\"path\": \"%s\"}".formatted(exchange.getRequestURI().getPath()).getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        String url = "http://127.0.0.1:" + server.getAddress().getPort();
        registry.add("CATALOG_URL", () -> url);
        registry.add("BOOKING_URL", () -> url);
        registry.add("PAYMENT_URL", () -> url);
        // Không có Redis: gateway vẫn cho request đi qua.
        registry.add("CACHE_REDIS_URL", () -> "redis://127.0.0.1:1/0");
    }

    @LocalServerPort
    int port;

    @Test
    void opensWithoutTokenAndListsServices() {
        WebTestClient client = WebTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build();

        client.get().uri("/swagger-ui.html").exchange().expectStatus().is3xxRedirection();
        client.get().uri("/v3/api-docs/swagger-config").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.urls[?(@.url == '/v3/api-docs/catalog')]").exists()
                .jsonPath("$.urls[?(@.url == '/v3/api-docs/booking')]").exists()
                .jsonPath("$.urls[?(@.url == '/v3/api-docs/payment')]").exists();
        for (String service : new String[] {"catalog", "booking", "payment"}) {
            client.get().uri("/v3/api-docs/" + service).exchange().expectStatus().isOk().expectBody()
                    .jsonPath("$.path").isEqualTo("/v3/api-docs");
        }
        client.get().uri("/api/v1/bookings").exchange().expectStatus().isUnauthorized();
    }
}
