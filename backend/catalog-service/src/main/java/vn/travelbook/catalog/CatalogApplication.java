package vn.travelbook.catalog;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import vn.travelbook.common.messaging.MessagingSupport;
import vn.travelbook.common.messaging.Topics;
import vn.travelbook.common.web.WebSupport;

@SpringBootApplication
@Import({WebSupport.class, MessagingSupport.class})
public class CatalogApplication {

    public static void main(String[] args) {
        SpringApplication.run(CatalogApplication.class, args);
    }

    @Bean
    NewTopic catalogTopic() {
        return Topics.topic(Topics.CATALOG);
    }
}
