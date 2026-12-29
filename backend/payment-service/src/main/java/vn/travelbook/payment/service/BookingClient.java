package vn.travelbook.payment.service;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import vn.travelbook.common.web.ApiException;

/**
 * Hỏi booking-service số tiền và hạn giữ chỗ bằng chính token của khách, nên booking-service tự kiểm tra
 * booking có phải của khách này không.
 */
@Component
class BookingClient {

    private static final Logger log = LoggerFactory.getLogger(BookingClient.class);

    record BookingInfo(
            Long id, String code, String status, String confirmationMode, long totalAmount, Instant expiresAt) {}

    private final RestClient http;

    BookingClient(RestClient.Builder builder, @Value("${travelbook.booking.url}") String url) {
        JdkClientHttpRequestFactory requests = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1))
                .build());
        requests.setReadTimeout(Duration.ofSeconds(3));
        this.http = builder.requestFactory(requests).baseUrl(url).build();
    }

    BookingInfo get(Long bookingId, String accessToken) {
        try {
            return http.get()
                    .uri("/api/v1/bookings/{id}", bookingId)
                    .headers(headers -> headers.setBearerAuth(accessToken))
                    .retrieve()
                    .body(BookingInfo.class);
        } catch (HttpClientErrorException.NotFound e) {
            throw ApiException.notFound("Không tìm thấy booking");
        } catch (RestClientException e) {
            log.warn("Không hỏi được booking {}: {}", bookingId, e.getMessage());
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "BOOKING_UNAVAILABLE",
                    "Chưa kiểm tra được đặt phòng của bạn, vui lòng thử lại sau ít giây");
        }
    }
}
