package com.inventory.inventorytrackingapp.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.inventory.inventorytrackingapp.exception.TooManyRequestsException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

class LoginAttemptLimiterTest {

    /** A clock the test can move forward. */
    static class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-01-01T10:00:00Z");

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("UTC");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    private final MutableClock clock = new MutableClock();
    private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(5, 15, clock);

    private void fail(String key, int times) {
        for (int i = 0; i < times; i++) {
            limiter.checkAllowed(key);
            limiter.recordFailure(key);
        }
    }

    @Test
    void anUnknownKeyIsAllowed() {
        assertThatCode(() -> limiter.checkAllowed("a@x.com")).doesNotThrowAnyException();
    }

    @Test
    void fourFailuresAreStillAllowed() {
        fail("a@x.com", 4);
        assertThatCode(() -> limiter.checkAllowed("a@x.com")).doesNotThrowAnyException();
    }

    @Test
    void theFifthFailureLocksTheKey() {
        fail("a@x.com", 5);
        TooManyRequestsException ex = org.junit.jupiter.api.Assertions.assertThrows(
                TooManyRequestsException.class, () -> limiter.checkAllowed("a@x.com"));
        assertThat(ex.getRetryAfterSeconds()).isEqualTo(900);
    }

    @Test
    void theLockEndsAfterFifteenMinutes() {
        fail("a@x.com", 5);
        clock.advance(Duration.ofMinutes(14));
        assertThatThrownBy(() -> limiter.checkAllowed("a@x.com")).isInstanceOf(TooManyRequestsException.class);
        clock.advance(Duration.ofMinutes(2));
        assertThatCode(() -> limiter.checkAllowed("a@x.com")).doesNotThrowAnyException();
    }

    @Test
    void afterTheLockEndsTheCountStartsAgain() {
        fail("a@x.com", 5);
        clock.advance(Duration.ofMinutes(16));
        fail("a@x.com", 4);
        assertThatCode(() -> limiter.checkAllowed("a@x.com")).doesNotThrowAnyException();
    }

    @Test
    void aSuccessfulLoginClearsTheFailures() {
        fail("a@x.com", 4);
        limiter.recordSuccess("a@x.com");
        fail("a@x.com", 4);
        assertThatCode(() -> limiter.checkAllowed("a@x.com")).doesNotThrowAnyException();
    }

    @Test
    void oldFailuresExpire() {
        fail("a@x.com", 4);
        clock.advance(Duration.ofMinutes(20));
        fail("a@x.com", 4);   // the first four no longer count
        assertThatCode(() -> limiter.checkAllowed("a@x.com")).doesNotThrowAnyException();
    }

    @Test
    void keysAreIndependent() {
        fail("a@x.com", 5);
        assertThatCode(() -> limiter.checkAllowed("b@x.com")).doesNotThrowAnyException();
    }

    @Test
    void memoryStaysBoundedUnderEmailSpraying() {
        fail("victim@x.com", 5);
        for (int i = 0; i < 12_000; i++) {
            limiter.recordFailure("spray-" + i + "@x.com");
        }
        assertThat(limiter.trackedCount()).isLessThanOrEqualTo(10_000);
        // Locked accounts are preserved over single-failure unlocked spray entries
        assertThatThrownBy(() -> limiter.checkAllowed("victim@x.com")).isInstanceOf(TooManyRequestsException.class);
    }
}
