package org.example.stockflow.auth;

import java.time.Clock;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PasswordAttemptLimiterTest {
    @Test
    void opensAgainAtTheEndOfTheFiveMinuteWindow() {
        var clock = mock(Clock.class);
        when(clock.millis()).thenReturn(1_000L);
        var limiter = new PasswordAttemptLimiter(clock);
        for (int attempt = 0; attempt < 5; attempt++) {
            assertTrue(limiter.allows(1));
            limiter.failed(1);
        }
        when(clock.millis()).thenReturn(300_999L);
        assertFalse(limiter.allows(1));
        assertTrue(limiter.allows(2));
        when(clock.millis()).thenReturn(301_000L);
        assertTrue(limiter.allows(1));
    }
}
