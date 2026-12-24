package vn.travelbook.common.security;

import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;

public record CurrentUser(UUID id, String name) {

    public static CurrentUser from(Jwt jwt) {
        String name = jwt.getClaimAsString("name");
        return new CurrentUser(
                UUID.fromString(jwt.getSubject()), name != null ? name : jwt.getClaimAsString("preferred_username"));
    }
}
