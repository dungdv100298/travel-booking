package vn.travelbook.common.security;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import vn.travelbook.common.web.Problems;

/**
 * Mỗi service tự kiểm tra token, không tin gateway. Quyền cụ thể kiểm tra bằng {@code @PreAuthorize}
 * ở service, dữ liệu của ai thì kiểm tra trong câu truy vấn.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    static final String API_CLIENT = "travelbook-api";

    @Bean
    SecurityFilterChain api(
            HttpSecurity http, Problems problems, @Value("${travelbook.security.public-get-paths:}") String[] publicGetPaths)
            throws Exception {
        AuthenticationEntryPoint unauthenticated = (request, response, e) ->
                problems.write(response, HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Bạn cần đăng nhập để tiếp tục");
        AccessDeniedHandler denied = (request, response, e) ->
                problems.write(response, HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền thực hiện thao tác này");
        return http
                // Không dùng cookie nên không có CSRF; CSRF của trình duyệt do BFF xử lý.
                .csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers("/actuator/health/**", "/actuator/prometheus").permitAll();
                    for (String path : publicGetPaths) {
                        auth.requestMatchers(HttpMethod.GET, path).permitAll();
                    }
                    auth.anyRequest().authenticated();
                })
                .oauth2ResourceServer(rs -> rs
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtConverter()))
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler(denied))
                .exceptionHandling(e -> e.authenticationEntryPoint(unauthenticated).accessDeniedHandler(denied))
                .build();
    }

    public static JwtAuthenticationConverter jwtConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(SecurityConfig::authorities);
        return converter;
    }

    /** Vai trò realm thành {@code ROLE_X}; quyền của client travelbook-api giữ nguyên tên. */
    static List<GrantedAuthority> authorities(Jwt jwt) {
        List<GrantedAuthority> result = new ArrayList<>();
        for (String role : roles(jwt.getClaimAsMap("realm_access"))) {
            result.add(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
        }
        Map<String, Object> resources = jwt.getClaimAsMap("resource_access");
        if (resources != null && resources.get(API_CLIENT) instanceof Map<?, ?> api) {
            for (String permission : roles(api)) {
                result.add(new SimpleGrantedAuthority(permission));
            }
        }
        return result;
    }

    private static List<String> roles(Map<?, ?> claim) {
        return claim != null && claim.get("roles") instanceof List<?> roles
                ? roles.stream().map(String::valueOf).toList()
                : List.of();
    }
}
