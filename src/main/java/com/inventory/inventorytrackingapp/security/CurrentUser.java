package com.inventory.inventorytrackingapp.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
/**
 * The only place that reads the logged-in user. Services ask for businessId() and
 * use it in every query, which is how one business can never see another's data.
 */
@Component
public class CurrentUser {

    public Long businessId() {
        Number value = jwt().getClaim("businessId");
        return value.longValue();
    }

    public Long userId() {
        return Long.valueOf(jwt().getSubject());
    }

    /** The role as currently stored for this user (see SecurityConfig), e.g. OWNER. */
    public String role() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth.getAuthorities().stream()
                .map(authority -> authority.getAuthority().replaceFirst("^ROLE_", ""))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("The current user has no role"));
    }

    private Jwt jwt() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken token) {
            return token.getToken();
        }
        throw new IllegalStateException("No authenticated user in this request");
    }
}
