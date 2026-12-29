package vn.travelbook.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.EntityExchangeResult;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Gateway chạy thật với Redis thật, token ký RS256; server giả đóng vai Keycloak (JWKS) và các service. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class GatewayTest {

    static final String ISSUER = "http://localhost:8180/realms/travelbook";
    static final RSAKey KEY = newKey();

    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:8.12.2-alpine").withExposedPorts(6379);

    @DynamicPropertySource
    static void backends(DynamicPropertyRegistry registry) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            boolean jwks = exchange.getRequestURI().getPath().equals("/jwks");
            byte[] body = (jwks
                            ? new JWKSet(KEY.toPublicJWK()).toString()
                            : "{\"authorization\": %s}".formatted(exchange.getRequestHeaders().containsKey("Authorization")))
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        String url = "http://127.0.0.1:" + server.getAddress().getPort();
        registry.add("KEYCLOAK_ISSUER", () -> ISSUER);
        registry.add("KEYCLOAK_JWKS_URI", () -> url + "/jwks");
        registry.add("CATALOG_URL", () -> url);
        registry.add("PAYMENT_URL", () -> url);
        // Cổng không có ai nghe: đóng vai booking-service đang chết.
        registry.add("BOOKING_URL", () -> "http://127.0.0.1:1");
        registry.add("CACHE_REDIS_URL", () -> "redis://%s:%d/0".formatted(REDIS.getHost(), REDIS.getMappedPort(6379)));
        registry.add("TRUSTED_PROXIES", () -> "127.0.0.1/32,::1/128");
    }

    @LocalServerPort
    int port;

    @Test
    void publicPathsNeedNoToken() {
        assertThat(call(HttpMethod.GET, "/api/v1/properties/the-grand", null, "10.0.0.1").status()).isEqualTo(200);
        assertThat(call(HttpMethod.POST, "/api/v1/properties", null, "10.0.0.1").status()).isEqualTo(401);
    }

    @Test
    void rolesOpenTheirOwnPathsOnly() throws Exception {
        String client = token("client");
        String supplier = token("supplier");
        String staff = token("staff");

        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties", null, null)).returns(401, Result::status).returns("UNAUTHENTICATED", Result::code);
        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties", client, null)).returns(403, Result::status).returns("FORBIDDEN", Result::code);
        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties", supplier, null).status()).isEqualTo(200);
        assertThat(call(HttpMethod.GET, "/api/v1/admin/properties", supplier, null).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/v1/admin/properties", staff, null).status()).isEqualTo(200);
        assertThat(call(HttpMethod.GET, "/api/v1/bookings", staff, null).status()).isEqualTo(403);
        assertThat(call(HttpMethod.GET, "/api/v1/khong-co", client, null).status()).isEqualTo(403);
    }

    @Test
    void rejectsForgedExpiredOrForeignTokens() throws Exception {
        Instant now = Instant.now();

        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties", sign(newKey(), claims("supplier").build()), null).status()).isEqualTo(401);
        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties",
                sign(KEY, claims("supplier").expirationTime(Date.from(now.minusSeconds(120))).build()), null).status()).isEqualTo(401);
        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties",
                sign(KEY, claims("supplier").issuer("http://ke-gia").build()), null).status()).isEqualTo(401);
        assertThat(call(HttpMethod.GET, "/api/v1/supplier/properties",
                sign(KEY, claims("supplier").audience("ung-dung-khac").build()), null).status()).isEqualTo(401);
    }

    @Test
    void limitsPublicTrafficPerClientIp() {
        String path = "/api/v1/amenities";
        for (int i = 0; i < 100; i++) {
            assertThat(call(HttpMethod.GET, path, null, "203.0.113.7").status()).isEqualTo(200);
        }

        Result blocked = call(HttpMethod.GET, path, null, "203.0.113.7");
        assertThat(blocked.status()).isEqualTo(429);
        assertThat(blocked.code()).isEqualTo("RATE_LIMITED");
        assertThat(blocked.retryAfter()).isBetween(1L, 900L);
        // Khách tự thêm IP vào đầu header cũng không thoát được giới hạn.
        assertThat(call(HttpMethod.GET, path, null, "1.2.3.4, 203.0.113.7").status()).isEqualTo(429);
        assertThat(call(HttpMethod.GET, path, null, "203.0.113.8").status()).isEqualTo(200);
        // BFF gọi cho dữ liệu cache chung, không gắn với khách nào.
        assertThat(call(HttpMethod.GET, path, null, null).status()).isEqualTo(200);
    }

    @Test
    void limitsBookingCreationPerUser() throws Exception {
        String user = token("client");
        for (int i = 0; i < 10; i++) {
            assertThat(call(HttpMethod.POST, "/api/v1/bookings", user, null).status()).isEqualTo(503);
        }

        assertThat(call(HttpMethod.POST, "/api/v1/bookings", user, null).status()).isEqualTo(429);
        assertThat(call(HttpMethod.POST, "/api/v1/bookings", token("client"), null).status()).isEqualTo(503);
        assertThat(call(HttpMethod.GET, "/api/v1/bookings", user, null).status()).isEqualTo(503);
    }

    @Test
    void limitsPaymentCreationButNotStatusOrWebhooks() throws Exception {
        String user = token("client");
        for (int i = 0; i < 30; i++) {
            assertThat(call(HttpMethod.POST, "/api/v1/payments", user, null).status()).isEqualTo(200);
        }

        assertThat(call(HttpMethod.POST, "/api/v1/payments", user, null).status()).isEqualTo(429);
        assertThat(call(HttpMethod.GET, "/api/v1/payments?bookingId=1", user, null).status()).isEqualTo(200);
        // Cổng thanh toán gọi từ một IP cho mọi giao dịch, vượt xa giới hạn 100 của nhóm public.
        for (int i = 0; i < 150; i++) {
            assertThat(call(HttpMethod.GET, "/api/v1/payments/webhooks/simulator", null, "203.0.113.50").status()).isEqualTo(200);
        }
    }

    @Test
    void onlyClientsReachPaymentsAndOnlyWebhooksArePublic() throws Exception {
        assertThat(call(HttpMethod.GET, "/api/v1/payments?bookingId=1", null, null).status()).isEqualTo(401);
        assertThat(call(HttpMethod.GET, "/api/v1/payments?bookingId=1", token("supplier"), null).status()).isEqualTo(403);
        assertThat(call(HttpMethod.POST, "/api/v1/payments/webhooks/simulator", null, null).status()).isEqualTo(401);
    }

    @Test
    void deadServiceBecomes503Problem() throws Exception {
        assertThat(call(HttpMethod.GET, "/api/v1/bookings", token("client"), null)).returns(503, Result::status).returns("SERVICE_UNAVAILABLE", Result::code);
    }

    @Test
    void healthIsPublicButOtherActuatorEndpointsAreNot() {
        assertThat(call(HttpMethod.GET, "/actuator/health/readiness", null, null).status()).isEqualTo(200);
        assertThat(call(HttpMethod.GET, "/actuator/env", null, null).status()).isEqualTo(401);
    }

    @Test
    void apiDocsAreClosedOutsideDev() {
        for (String path : List.of("/swagger-ui.html", "/v3/api-docs", "/v3/api-docs/catalog", "/v3/api-docs/booking", "/v3/api-docs/payment")) {
            assertThat(call(HttpMethod.GET, path, null, null).status()).as(path).isEqualTo(401);
        }
    }

    record Result(int status, String code, Long retryAfter) {}

    private Result call(HttpMethod method, String path, String token, String forwardedFor) {
        WebTestClient client = WebTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build();
        EntityExchangeResult<Map<String, Object>> result = client.method(method).uri(path)
                .headers(headers -> {
                    if (token != null) {
                        headers.setBearerAuth(token);
                    }
                    if (forwardedFor != null) {
                        headers.set("X-Forwarded-For", forwardedFor);
                    }
                })
                .exchange()
                .expectBody(new org.springframework.core.ParameterizedTypeReference<Map<String, Object>>() {})
                .returnResult();
        Map<String, Object> body = result.getResponseBody();
        String retryAfter = result.getResponseHeaders().getFirst("Retry-After");
        return new Result(
                result.getStatus().value(),
                body == null ? null : (String) body.get("code"),
                retryAfter == null ? null : Long.valueOf(retryAfter));
    }

    private static String token(String role) throws JOSEException {
        return sign(KEY, claims(role).build());
    }

    private static JWTClaimsSet.Builder claims(String role) {
        Instant now = Instant.now();
        return new JWTClaimsSet.Builder()
                .subject(UUID.randomUUID().toString())
                .issuer(ISSUER)
                .audience("travelbook-api")
                .issueTime(Date.from(now.minusSeconds(300)))
                .expirationTime(Date.from(now.plusSeconds(300)))
                .claim("realm_access", Map.of("roles", List.of(role)));
    }

    private static String sign(RSAKey key, JWTClaimsSet claims) throws JOSEException {
        SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID("test").build(), claims);
        jwt.sign(new RSASSASigner(key));
        return jwt.serialize();
    }

    private static RSAKey newKey() {
        try {
            return new RSAKeyGenerator(2048).keyID("test").algorithm(JWSAlgorithm.RS256).generate();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }
}
