package vn.travelbook.common.messaging;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import javax.sql.DataSource;
import org.apache.kafka.common.TopicPartition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.kafka.support.ExponentialBackOffWithMaxRetries;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import vn.travelbook.common.data.DataProblemHandler;

/** Outbox, consumer idempotent và dead letter topic. Cần migration {@code classpath:db/common}. */
@Configuration
@EnableScheduling
@Import(DataProblemHandler.class)
public class MessagingSupport {

    @Bean
    Outbox outbox(JdbcClient jdbc, JsonMapper json, Clock clock) {
        return new Outbox(jdbc, json, clock);
    }

    @Bean
    OutboxPublisher outboxPublisher(DataSource dataSource, KafkaTemplate<String, String> kafka) {
        return new OutboxPublisher(dataSource, kafka);
    }

    @Bean
    ProcessedEvents processedEvents(JdbcClient jdbc) {
        return new ProcessedEvents(jdbc);
    }

    /** Thử lại 4 lần (1s, 2s, 4s, 8s) rồi chuyển vào DLT. Message sai định dạng vào DLT ngay. */
    @Bean
    DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<String, String> kafka) {
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
                kafka, (message, e) -> new TopicPartition(message.topic() + Topics.DLT_SUFFIX, -1));
        ExponentialBackOffWithMaxRetries backOff = new ExponentialBackOffWithMaxRetries(4);
        backOff.setInitialInterval(1_000);
        backOff.setMultiplier(2);
        DefaultErrorHandler handler = new DefaultErrorHandler(recoverer, backOff);
        handler.addNotRetryableExceptions(JacksonException.class);
        return handler;
    }

    @Bean
    Gauge outboxAge(MeterRegistry registry, JdbcClient jdbc) {
        return Gauge.builder("outbox.oldest.age", () -> jdbc.sql("""
                        SELECT coalesce(extract(epoch FROM now() - min(created_at)), 0)::float8
                          FROM outbox WHERE published_at IS NULL
                        """).query(Double.class).single())
                .description("Tuổi của event cũ nhất chưa gửi")
                .baseUnit("seconds")
                .register(registry);
    }

    @Bean
    Cleanup messagingCleanup(JdbcClient jdbc) {
        return new Cleanup(jdbc);
    }

    static class Cleanup {

        private final JdbcClient jdbc;

        Cleanup(JdbcClient jdbc) {
            this.jdbc = jdbc;
        }

        /** Giữ processed_event lâu hơn thời gian Kafka giữ message (mặc định 7 ngày). */
        @Scheduled(initialDelay = 3_600_000, fixedDelay = 3_600_000)
        void deleteOld() {
            jdbc.sql("DELETE FROM outbox WHERE published_at < now() - interval '7 days'").update();
            jdbc.sql("DELETE FROM processed_event WHERE processed_at < now() - interval '30 days'").update();
        }
    }
}
