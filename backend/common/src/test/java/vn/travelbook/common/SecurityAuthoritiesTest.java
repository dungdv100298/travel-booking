package vn.travelbook.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import vn.travelbook.common.security.SecurityConfig;

class SecurityAuthoritiesTest {

    private final JwtAuthenticationConverter converter = SecurityConfig.jwtConverter();

    @Test
    void mapsRealmRolesAndApiPermissions() {
        Jwt jwt = token()
                .claim("realm_access", Map.of("roles", List.of("staff", "supplier_manager")))
                .claim("resource_access", Map.of(
                        "travelbook-api", Map.of("roles", List.of("property:review")),
                        "account", Map.of("roles", List.of("manage-account"))))
                .build();

        assertThat(converter.convert(jwt).getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .contains("ROLE_STAFF", "ROLE_SUPPLIER_MANAGER", "property:review")
                .doesNotContain("manage-account");
    }

    @Test
    void tokenWithoutRolesHasNoPermission() {
        assertThat(converter.convert(token().build()).getAuthorities())
                .extracting(GrantedAuthority::getAuthority)
                .noneMatch(a -> a.startsWith("ROLE_") || a.contains(":"));
    }

    private static Jwt.Builder token() {
        return Jwt.withTokenValue("t").header("alg", "RS256").subject("00000000-0000-4000-8000-000000000301");
    }
}
