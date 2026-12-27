package vn.travelbook.catalog.event;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.common.messaging.EventEnvelope;
import vn.travelbook.common.messaging.Topics;

/**
 * Xóa cache trang chi tiết property ở Next.js. Xóa cache là idempotent nên không cần processed_event;
 * gọi lỗi thì bỏ qua vì TTL đã giới hạn thời gian hiển thị dữ liệu cũ.
 */
@Component
@ConditionalOnExpression("!'${travelbook.web.revalidate-url:}'.isBlank()")
class WebCacheInvalidator {

    private static final Logger log = LoggerFactory.getLogger(WebCacheInvalidator.class);

    private final RestClient web;
    private final JsonMapper json;

    WebCacheInvalidator(
            RestClient.Builder builder,
            JsonMapper json,
            @Value("${travelbook.web.revalidate-url}") String url,
            @Value("${travelbook.web.revalidate-secret}") String secret) {
        // Mặc định HttpClient gửi Upgrade: h2c, và Next.js đóng kết nối khi thấy header này.
        JdkClientHttpRequestFactory requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(2))
                .build());
        requests.setReadTimeout(Duration.ofSeconds(2));
        this.web = builder.requestFactory(requests)
                .baseUrl(url)
                .defaultHeaders(headers -> headers.setBearerAuth(secret))
                .build();
        this.json = json;
    }

    @KafkaListener(topics = Topics.CATALOG, groupId = "catalog-web-cache")
    void onCatalogEvent(String message) {
        EventEnvelope event = json.readValue(message, EventEnvelope.class);
        long propertyId = event.payload().path("propertyId").asLong();
        try {
            web.post().body(Map.of("tags", List.of("property:" + propertyId))).retrieve().toBodilessEntity();
        } catch (RestClientException e) {
            log.warn("Không xóa được cache web của property {}: {}", propertyId, e.getMessage());
        }
    }
}
