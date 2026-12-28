package com.inventory.inventorytrackingapp.config;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Active only with SPRING_PROFILES_ACTIVE=prod. The application refuses to start if it is still using the
 * development secrets that are public in the source code.
 */
@Component
@Profile("prod")
public class ProductionSafetyCheck implements InitializingBean {

    private static final Set<String> WEAK_DB_PASSWORDS = Set.of("inventory", "root", "password", "admin", "123456");

    private final String jwtSecret;
    private final String dbPassword;
    private final List<String> allowedOrigins;

    @org.springframework.beans.factory.annotation.Autowired
    public ProductionSafetyCheck(@Value("${app.jwt.secret}") String jwtSecret,
                                 @Value("${spring.datasource.password}") String dbPassword,
                                 @Value("${app.cors.allowed-origins:}") List<String> allowedOrigins) {
        this.jwtSecret = jwtSecret;
        this.dbPassword = dbPassword;
        this.allowedOrigins = allowedOrigins;
    }

    public ProductionSafetyCheck(String jwtSecret, String dbPassword) {
        this(jwtSecret, dbPassword, List.of("https://app.example.com"));
    }

    @Override
    public void afterPropertiesSet() {
        List<String> problems = problems(jwtSecret, dbPassword, allowedOrigins);
        if (!problems.isEmpty()) {
            throw new IllegalStateException("Unsafe production configuration: " + String.join("; ", problems));
        }
    }

    public static List<String> problems(String jwtSecret, String dbPassword) {
        return problems(jwtSecret, dbPassword, List.of("https://app.example.com"));
    }

    public static List<String> problems(String jwtSecret, String dbPassword, List<String> allowedOrigins) {
        List<String> problems = new ArrayList<>();
        if (jwtSecret == null || jwtSecret.length() < 32) {
            problems.add("JWT_SECRET must be at least 32 characters");
        } else if (jwtSecret.startsWith("dev-only") || jwtSecret.contains("change-me")) {
            problems.add("JWT_SECRET is still the development default");
        }
        if (dbPassword == null || dbPassword.isBlank() || WEAK_DB_PASSWORDS.contains(dbPassword)) {
            problems.add("DB_PASSWORD is empty or a well-known default");
        }
        if (allowedOrigins == null || allowedOrigins.isEmpty()
                || allowedOrigins.stream().allMatch(o -> o == null || o.isBlank())) {
            problems.add("CORS_ALLOWED_ORIGINS must not be empty");
        } else if (allowedOrigins.stream().anyMatch(o -> o != null && o.trim().equals("*"))) {
            problems.add("CORS_ALLOWED_ORIGINS must not use wildcard '*' in production");
        }
        return problems;
    }
}
