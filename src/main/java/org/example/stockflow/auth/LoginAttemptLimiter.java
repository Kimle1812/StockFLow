package org.example.stockflow.auth;

import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
class LoginAttemptLimiter {
    private static final long WINDOW = 5 * 60_000L;
    private static final int MAX_KEYS = 10_000;
    private final Map<String, Bucket> buckets = new HashMap<>();
    private final int pairLimit;

    LoginAttemptLimiter() { this(5); }

    LoginAttemptLimiter(int pairLimit) { this.pairLimit = pairLimit; }

    synchronized boolean reserve(String source, String email) {
        long now = Clock.systemUTC().millis();
        buckets.values().removeIf(bucket -> bucket.expiresAt <= now);
        if (buckets.size() >= MAX_KEYS - 2) return false;
        Bucket ip = buckets.computeIfAbsent("ip:" + source, unused -> new Bucket(now + WINDOW));
        Bucket pair = buckets.computeIfAbsent("pair:" + source + ":" + email, unused -> new Bucket(now + WINDOW));
        if (ip.count >= 30 || pair.count >= pairLimit) return false;
        ip.count++;
        pair.count++;
        return true;
    }

    synchronized void authenticated(String source, String email) {
        release("ip:" + source);
        release("pair:" + source + ":" + email);
    }

    private void release(String key) {
        Bucket bucket = buckets.get(key);
        if (bucket != null && bucket.count > 0) bucket.count--;
    }

    private static final class Bucket {
        final long expiresAt;
        int count;
        Bucket(long expiresAt) { this.expiresAt = expiresAt; }
    }
}
