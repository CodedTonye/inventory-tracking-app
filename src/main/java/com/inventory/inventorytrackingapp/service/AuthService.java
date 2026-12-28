package com.inventory.inventorytrackingapp.service;

import com.inventory.inventorytrackingapp.data.entity.AppUser;
import com.inventory.inventorytrackingapp.data.entity.Business;
import com.inventory.inventorytrackingapp.data.enums.Role;
import com.inventory.inventorytrackingapp.data.repository.BusinessRepository;
import com.inventory.inventorytrackingapp.data.repository.UserRepository;
import com.inventory.inventorytrackingapp.dto.request.LoginRequest;
import com.inventory.inventorytrackingapp.dto.request.RegisterRequest;
import com.inventory.inventorytrackingapp.dto.response.AuthResponse;
import com.inventory.inventorytrackingapp.dto.response.UserResponse;
import com.inventory.inventorytrackingapp.exception.BusinessRuleException;
import com.inventory.inventorytrackingapp.exception.ConflictException;
import com.inventory.inventorytrackingapp.security.JwtService;
import com.inventory.inventorytrackingapp.security.LoginAttemptLimiter;
import com.inventory.inventorytrackingapp.util.Names;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final BusinessRepository businesses;
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final LoginAttemptLimiter loginAttempts;
    private final boolean registrationEnabled;
    private volatile String dummyHash;

    public AuthService(BusinessRepository businesses, UserRepository users, PasswordEncoder passwordEncoder,
                       JwtService jwtService, LoginAttemptLimiter loginAttempts,
                       @Value("${app.registration.enabled:true}") boolean registrationEnabled) {
        this.businesses = businesses;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginAttempts = loginAttempts;
        this.registrationEnabled = registrationEnabled;
    }

    /** Creates a new business and its owner in one transaction: both exist or neither does. */
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (!registrationEnabled) {
            throw new AccessDeniedException("Registration is closed");
        }
        String email = Names.requireValidEmail(request.email());
        String businessName = Names.requireValid(request.businessName(), "Business name");
        String ownerName = Names.requireValid(request.ownerName(), "Owner name");
        validateNewPassword(request.password(), email);

        if (users.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("An account with this email already exists");
        }
        Business business = new Business();
        business.setName(businessName);
        business.setCurrency(SettingsService.validCurrency(request.currency()));
        if (request.timezone() != null && !request.timezone().isBlank()) {
            business.setTimezone(SettingsService.validZone(request.timezone()));
        }
        businesses.save(business);

        AppUser owner = new AppUser();
        owner.setBusinessId(business.getId());
        owner.setName(ownerName);
        owner.setEmail(email);
        owner.setPasswordHash(passwordEncoder.encode(request.password()));
        owner.setRole(Role.OWNER);
        users.save(owner);

        // Clear any stale pre-registration failed login lockouts for this brand-new account.
        loginAttempts.recordSuccess(email);
        return toResponse(owner);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        if (Names.containsWhitespace(request.email()) || Names.containsWhitespace(request.password())) {
            throw new BusinessRuleException("Email and password must not contain spaces");
        }
        String email = Names.normalizeEmail(request.email());
        loginAttempts.checkAllowed(email);

        Optional<AppUser> found = users.findByEmailIgnoreCase(email).filter(AppUser::isActive);
        // Always run one password comparison, even for an unknown e-mail or over-length password,
        // so response time never reveals which e-mails exist and BCrypt never crashes on >72 UTF-8 bytes.
        String hash = found.map(AppUser::getPasswordHash).orElseGet(this::dummyHash);
        boolean passwordMatches;
        if (!Names.fitsBcrypt(request.password())) {
            passwordEncoder.matches("over-length-password", dummyHash());
            passwordMatches = false;
        } else {
            passwordMatches = passwordEncoder.matches(request.password(), hash);
        }

        if (found.isEmpty() || !passwordMatches) {
            loginAttempts.recordFailure(email);
            // Same message for "no such user", "disabled" and "wrong password".
            throw new BadCredentialsException("Invalid credentials");
        }
        loginAttempts.recordSuccess(email);
        return toResponse(found.get());
    }

    private static void validateNewPassword(String password, String email) {
        if (Names.containsWhitespace(password)) {
            throw new BusinessRuleException("Password must not contain spaces");
        }
        if (!Names.fitsBcrypt(password)) {
            throw new BusinessRuleException("Password must be at most 72 bytes (UTF-8)");
        }
        if (password.equalsIgnoreCase(email)) {
            throw new BusinessRuleException("Password must not be the same as your email address");
        }
    }

    private String dummyHash() {
        if (dummyHash == null) {
            dummyHash = passwordEncoder.encode("not-a-real-password");
        }
        return dummyHash;
    }

    private AuthResponse toResponse(AppUser user) {
        return new AuthResponse(jwtService.issue(user), "Bearer", jwtService.ttlSeconds(), UserResponse.from(user));
    }
}
