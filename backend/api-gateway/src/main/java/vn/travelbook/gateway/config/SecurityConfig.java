package vn.travelbook.gateway.config;

import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.ServerAuthenticationEntryPoint;
import org.springframework.security.web.server.authorization.ServerAccessDeniedHandler;
import org.springframework.security.web.server.context.NoOpServerSecurityContextRepository;
import reactor.core.publisher.Mono;
import vn.travelbook.gateway.error.Problems;

/** Lớp chặn đầu tiên theo vai trò và đường dẫn. Service vẫn tự kiểm tra lại token, quyền và chủ sở hữu. */
@Configuration
class SecurityConfig {

    private static final String[] PUBLIC_GET = {
        "/api/v1/properties",
        "/api/v1/properties/*",
        "/api/v1/locations",
        "/api/v1/amenities",
        "/api/v1/availability",
        "/api/v1/room-types/*/calendar",
        // Cổng thanh toán không có token; payment-service kiểm tra chữ ký.
        "/api/v1/payments/webhooks/*"
    };

    @Bean
    SecurityWebFilterChain gateway(ServerHttpSecurity http, Problems problems) {
        ServerAuthenticationEntryPoint unauthenticated = (exchange, e) -> problems.write(
                exchange.getResponse(), HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Bạn cần đăng nhập để tiếp tục");
        ServerAccessDeniedHandler denied = (exchange, e) -> problems.write(
                exchange.getResponse(), HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
        return http.csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .logout(ServerHttpSecurity.LogoutSpec::disable)
                .securityContextRepository(NoOpServerSecurityContextRepository.getInstance())
                .authorizeExchange(auth -> auth.pathMatchers("/actuator/health/**").permitAll()
                        .pathMatchers(HttpMethod.GET, PUBLIC_GET).permitAll()
                        .pathMatchers("/api/v1/admin/**").hasAnyRole("STAFF", "ADMIN")
                        .pathMatchers("/api/v1/supplier/**").hasRole("SUPPLIER")
                        .pathMatchers("/api/v1/bookings/**", "/api/v1/payments").hasRole("CLIENT")
                        .anyExchange().denyAll())
                .oauth2ResourceServer(rs -> rs
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(SecurityConfig::authenticate))
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler(denied))
                .exceptionHandling(e -> e.authenticationEntryPoint(unauthenticated).accessDeniedHandler(denied))
                .build();
    }

    private static Mono<AbstractAuthenticationToken> authenticate(Jwt jwt) {
        Map<String, Object> realm = jwt.getClaimAsMap("realm_access");
        List<SimpleGrantedAuthority> roles = realm != null && realm.get("roles") instanceof List<?> names
                ? names.stream()
                        .map(name -> new SimpleGrantedAuthority("ROLE_" + name.toString().toUpperCase()))
                        .toList()
                : List.of();
        return Mono.just(new JwtAuthenticationToken(jwt, roles));
    }
}
