package com.inventory.inventorytrackingapp.security;

import com.inventory.inventorytrackingapp.config.AppProperties;
import com.inventory.inventorytrackingapp.data.entity.AppUser;
import java.time.Duration;
import java.time.Instant;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
/** Creates the signed access token returned by /api/auth/login and /api/auth/register. */
@Service
public class JwtService {

    private final JwtEncoder encoder;
    private final AppProperties props;

    public JwtService(JwtEncoder encoder, AppProperties props) {
        this.encoder = encoder;
        this.props = props;
    }

    public long ttlSeconds() {
        return Duration.ofMinutes(props.jwt().ttlMinutes()).toSeconds();
    }

    public String issue(AppUser user) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("inventory-tracker")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(ttlSeconds()))
                .subject(String.valueOf(user.getId()))
                .claim("businessId", user.getBusinessId())
                .claim("role", user.getRole().name())
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
