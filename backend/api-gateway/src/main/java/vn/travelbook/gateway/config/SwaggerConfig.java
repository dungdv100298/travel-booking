package vn.travelbook.gateway.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.util.matcher.ServerWebExchangeMatchers;

/** Mở trang Swagger ở profile dev. Môi trường khác không có bean này nên SecurityConfig chặn hết. */
@Configuration
@ConditionalOnBooleanProperty("springdoc.swagger-ui.enabled")
class SwaggerConfig {

    @Bean
    @Order(0)
    SecurityWebFilterChain swagger(ServerHttpSecurity http) {
        return http.securityMatcher(ServerWebExchangeMatchers.pathMatchers(
                        HttpMethod.GET, "/swagger-ui.html", "/swagger-ui/**", "/webjars/**", "/v3/api-docs/**"))
                .authorizeExchange(auth -> auth.anyExchange().permitAll())
                .build();
    }
}
