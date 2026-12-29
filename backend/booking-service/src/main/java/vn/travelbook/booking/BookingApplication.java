package vn.travelbook.booking;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.kafka.core.KafkaAdmin;
import vn.travelbook.common.messaging.MessagingSupport;
import vn.travelbook.common.messaging.Topics;
import vn.travelbook.common.web.WebSupport;

@SpringBootApplication
@Import({WebSupport.class, MessagingSupport.class})
public class BookingApplication {

    public static void main(String[] args) {
        SpringApplication.run(BookingApplication.class, args);
    }

    /** Khai báo cả topic của service khác để consumer chạy được khi service đó chưa khởi động lần nào. */
    @Bean
    KafkaAdmin.NewTopics topics() {
        return new KafkaAdmin.NewTopics(new NewTopic[] {
            Topics.topic(Topics.BOOKING),
            Topics.topic(Topics.INVENTORY),
            Topics.topic(Topics.CATALOG),
            Topics.deadLetter(Topics.CATALOG),
            Topics.topic(Topics.PAYMENT),
            Topics.deadLetter(Topics.PAYMENT),
            Topics.topic(Topics.PAYMENT_COMMANDS)
        });
    }
}
