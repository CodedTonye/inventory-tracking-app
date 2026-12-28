package com.inventory.inventorytrackingapp.security;

import static com.inventory.inventorytrackingapp.TestData.user;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.inventory.inventorytrackingapp.config.AppProperties;
import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.enums.Role;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtException;

/** Runs the real signing and verification code (no Spring context needed). */
class JwtRoundTripTest {

    private static final String SECRET = "0123456789-0123456789-0123456789-ab";

    private AppProperties props(String secret) {
        return new AppProperties(new AppProperties.Jwt(secret, 60),
                new AppProperties.Notifications(false, "no-reply@test.local"),
                new AppProperties.Cors(List.of("http://localhost:5173")));
    }

    @Test
    void aTokenWeIssueCanBeVerifiedAndCarriesTheRightClaims() {
        SecurityConfig config = new SecurityConfig();
        AppProperties props = props(SECRET);
        JwtEncoder encoder = config.jwtEncoder(props);
        JwtDecoder decoder = config.jwtDecoder(props);
        JwtService service = new JwtService(encoder, props);
        AppUser owner = user(5L, Role.OWNER, true);

        String token = service.issue(owner);
        Jwt jwt = decoder.decode(token);

        assertThat(jwt.getSubject()).isEqualTo("5");
        assertThat(((Number) jwt.getClaim("businessId")).longValue()).isEqualTo(1L);
        assertThat(jwt.getClaimAsString("role")).isEqualTo("OWNER");
        assertThat(jwt.getExpiresAt()).isAfter(Instant.now().plusSeconds(3500));
        assertThat(service.ttlSeconds()).isEqualTo(3600);
    }

    @Test
    void aTamperedTokenIsRejected() {
        SecurityConfig config = new SecurityConfig();
        AppProperties props = props(SECRET);
        String token = new JwtService(config.jwtEncoder(props), props).issue(user(5L, Role.STAFF, true));
        String tampered = token.substring(0, token.length() - 3) + (token.endsWith("AAA") ? "BBB" : "AAA");

        assertThatThrownBy(() -> config.jwtDecoder(props).decode(tampered)).isInstanceOf(JwtException.class);
    }

    @Test
    void aTokenSignedWithAnotherSecretIsRejected() {
        SecurityConfig config = new SecurityConfig();
        AppProperties mine = props(SECRET);
        AppProperties other = props("another-secret-another-secret-another-secret");
        String token = new JwtService(config.jwtEncoder(other), other).issue(user(5L, Role.OWNER, true));

        assertThatThrownBy(() -> config.jwtDecoder(mine).decode(token)).isInstanceOf(JwtException.class);
    }

    @Test
    void aSecretShorterThan32CharactersIsRefused() {
        SecurityConfig config = new SecurityConfig();
        assertThatThrownBy(() -> config.jwtEncoder(props("too-short")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32");
    }
}
