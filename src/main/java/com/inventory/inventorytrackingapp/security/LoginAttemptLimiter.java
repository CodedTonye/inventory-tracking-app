package com.inventory.inventorytrackingapp.security;

import com.inventory.inventorytrackingapp.exception.TooManyRequestsException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Locks an e-mail address for a while after too many wrong passwords (default: 5 failures, 15 minutes).
 * It slows down password guessing. It lives in memory, so it resets when the application restarts and is
 * per application instance; with several instances behind a load balancer, move it to a shared store.
 */
@Component
public class LoginAttemptLimiter {

    private static final int CLEANUP_THRESHOLD = 10_000;

    private record Attempts(int failures, Instant windowStart, Instant lockedUntil) {
    }

    private final ConcurrentHashMap<String, Attempts> attempts = new ConcurrentHashMap<>();
    private final int maxFailures;
    private final Duration window;
    private final Clock clock;

    @Autowired
    public LoginAttemptLimiter(@Value("${app.security.login.max-failures:5}") int maxFailures,
                               @Value("${app.security.login.lock-minutes:15}") int lockMinutes) {
        this(maxFailures, lockMinutes, Clock.systemUTC());
    }

    public LoginAttemptLimiter(int maxFailures, int lockMinutes, Clock clock) {
        this.maxFailures = maxFailures;
        this.window = Duration.ofMinutes(lockMinutes);
        this.clock = clock;
    }

    /** Throws TooManyRequestsException while the key is locked. Call it before checking the password. */
    public void checkAllowed(String key) {
        Attempts current = attempts.get(key);
        Instant now = clock.instant();
        if (current != null && current.lockedUntil() != null && now.isBefore(current.lockedUntil())) {
            long seconds = Math.max(1, Duration.between(now, current.lockedUntil()).toSeconds());
            throw new TooManyRequestsException(
                    "Too many failed attempts. Try again in " + ((seconds + 59) / 60) + " minute(s).", seconds);
        }
    }

    public void recordFailure(String key) {
        Instant now = clock.instant();
        if (attempts.size() >= CLEANUP_THRESHOLD) {
            attempts.entrySet().removeIf(entry -> isExpired(entry.getValue(), now));
            if (attempts.size() >= CLEANUP_THRESHOLD) {
                evictOldest(CLEANUP_THRESHOLD / 4);
            }
        }
        attempts.compute(key, (k, current) -> {
            Attempts base = (current == null || isExpired(current, now)) ? new Attempts(0, now, null) : current;
            int failures = base.failures() + 1;
            Instant lockedUntil = failures >= maxFailures ? now.plus(window) : base.lockedUntil();
            return new Attempts(failures, base.windowStart(), lockedUntil);
        });
    }

    /** Hard memory bound against credential-stuffing with thousands of random e-mails inside one window. */
    private void evictOldest(int toRemove) {
        attempts.entrySet().stream()
                .sorted((a, b) -> {
                    boolean aLocked = a.getValue().lockedUntil() != null;
                    boolean bLocked = b.getValue().lockedUntil() != null;
                    if (aLocked != bLocked) {
                        return Boolean.compare(aLocked, bLocked); // evict unlocked entries first
                    }
                    return a.getValue().windowStart().compareTo(b.getValue().windowStart());
                })
                .limit(toRemove)
                .map(java.util.Map.Entry::getKey)
                .forEach(attempts::remove);
    }

    int trackedCount() {
        return attempts.size();
    }

    public void recordSuccess(String key) {
        attempts.remove(key);
    }

    private boolean isExpired(Attempts a, Instant now) {
        if (a.lockedUntil() != null) {
            return !now.isBefore(a.lockedUntil());
        }
        return !now.isBefore(a.windowStart().plus(window));
    }
}
