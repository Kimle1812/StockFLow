package org.example.stockflow.auth;

import java.security.SecureRandom;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.JwtException;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {
    @Test
    void tokenIssuerIsBoundToTheTestOrDevelopmentEnvironment() {
        var key = new byte[32];
        new SecureRandom().nextBytes(key);
        String localKey = Base64.getEncoder().encodeToString(key);
        var development = new JwtService(localKey, 1800, "jdbc:mysql://127.0.0.1:3306/stockflow_mini");
        var test = new JwtService(localKey, 1800, "jdbc:mysql://127.0.0.1:3306/stockflow_mini_test");
        var identity = new AuthenticatedUser(1L, "Issuer test", "issuer-fixture@example.invalid", "ADMIN", 0);
        String testToken = test.issue(identity, 0).accessToken();
        String developmentToken = development.issue(identity, 0).accessToken();

        assertEquals("stockflow-test", test.decoder().decode(testToken).getClaimAsString("iss"));
        assertEquals("stockflow", development.decoder().decode(developmentToken).getClaimAsString("iss"));
        assertThrows(JwtException.class, () -> development.decoder().decode(testToken));
        assertThrows(JwtException.class, () -> test.decoder().decode(developmentToken));
    }
}
