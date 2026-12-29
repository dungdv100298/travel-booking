package vn.travelbook.payment.gateway.simulator;

import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Cổng thanh toán giả lập, không thu tiền thật. Chỉ bật ở profile dev; môi trường khác không có bean nào
 * trong package này nên không ai xác nhận được booking mà không trả tiền.
 */
@Configuration
@ConditionalOnBooleanProperty("travelbook.payment.simulator.enabled")
@EnableConfigurationProperties(SimulatorConfig.Settings.class)
class SimulatorConfig {

    @ConfigurationProperties("travelbook.payment.simulator")
    record Settings(String publicUrl, String ipnUrl, String secret) {}

    @Bean
    SimulatorGateway simulatorGateway(Settings settings) {
        return new SimulatorGateway(settings);
    }

    /** Trang này đóng vai website bên ngoài nên mở công khai; đơn hàng được bảo vệ bằng chữ ký. */
    @Bean
    @Order(0)
    SecurityFilterChain simulator(HttpSecurity http) throws Exception {
        return http.securityMatcher("/simulator")
                .csrf(csrf -> csrf.disable())
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .build();
    }
}
