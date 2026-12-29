package vn.travelbook.payment;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Cấu hình như production: không bật profile dev. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class PaymentApplicationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18.7-alpine");

    @Container
    @ServiceConnection
    static final KafkaContainer KAFKA = new KafkaContainer("apache/kafka:4.3.2");

    @Autowired
    MockMvc mvc;

    @Test
    void healthIsPublicAndEverythingElseNeedsToken() throws Exception {
        mvc.perform(get("/actuator/health/readiness")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/anything"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    /** Lọt cổng giả lập ra ngoài dev là ai cũng xác nhận được booking mà không trả tiền. */
    @Test
    void simulatorIsClosedOutsideDev() throws Exception {
        mvc.perform(get("/simulator")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/payments/webhooks/simulator")).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/payments")
                        .with(jwt().authorities(new SimpleGrantedAuthority("booking:create"))
                                .jwt(token -> token.subject("00000000-0000-0000-0000-000000000001")))
                        .header("Idempotency-Key", "key-12345")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bookingId\": 1, \"method\": \"SIMULATOR\"}"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("PAYMENT_METHOD_UNAVAILABLE"));
    }
}
