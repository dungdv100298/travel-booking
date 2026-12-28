package vn.travelbook.common.web;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import vn.travelbook.common.security.SecurityConfig;

/** Lỗi, bảo mật và đồng hồ dùng chung cho mọi service. */
@Configuration
@Import({SecurityConfig.class, Problems.class, ProblemHandler.class, ApiDocs.class})
public class WebSupport {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
