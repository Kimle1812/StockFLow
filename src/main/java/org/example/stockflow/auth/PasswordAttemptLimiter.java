package org.example.stockflow.auth;

import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
class PasswordAttemptLimiter {
    private static final int LIMIT = 5;
    private static final int MAX_ACCOUNTS = 10_000;
    private static final long WINDOW_MILLIS = Duration.ofMinutes(5).toMillis();
    private final Clock clock;
    private final Map<Long, Bucket> failures = new HashMap<>();

    PasswordAttemptLimiter() {
        this(Clock.systemUTC());
    }

    PasswordAttemptLimiter(Clock clock) {
        this.clock = clock;
    }

    synchronized boolean allows(long userId) {
        long now = clock.millis();
        failures.values().removeIf(bucket -> bucket.expiresAt <= now);
        Bucket bucket = failures.get(userId);
        if (bucket == null) {
            if (failures.size() >= MAX_ACCOUNTS) return false;
            failures.put(userId, new Bucket(now + WINDOW_MILLIS));
            return true;
        }
        return bucket.count < LIMIT;
    }

    // Calls for the same user are serialized by the users row lock in AuthService.
    synchronized void failed(long userId) {
        Bucket bucket = failures.get(userId);
        if (bucket != null) bucket.count++;
    }

    private static final class Bucket {
        final long expiresAt;
        int count;

        Bucket(long expiresAt) {
            this.expiresAt = expiresAt;
        }
    }
}
