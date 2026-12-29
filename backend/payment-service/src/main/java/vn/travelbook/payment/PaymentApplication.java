package vn.travelbook.payment;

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
public class PaymentApplication {

    public static void main(String[] args) {
        SpringApplication.run(PaymentApplication.class, args);
    }

    @Bean
    KafkaAdmin.NewTopics topics() {
        return new KafkaAdmin.NewTopics(new NewTopic[] {
            Topics.topic(Topics.PAYMENT),
            Topics.topic(Topics.PAYMENT_COMMANDS),
            Topics.deadLetter(Topics.PAYMENT_COMMANDS)
        });
    }
}
