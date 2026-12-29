package org.example.stockflow.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Component;

@Component
class JwtService {
    private final String issuer;
    private final NimbusJwtEncoder encoder;
    private final NimbusJwtDecoder decoder;
    private final long expirationSeconds;

    JwtService(@Value("${JWT_SECRET:}") String base64,
               @Value("${JWT_EXPIRATION_SECONDS:1800}") long expirationSeconds,
               @Value("${spring.datasource.url}") String databaseUrl) {
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException ignored) {
            throw new IllegalStateException("JWT_SECRET must be a Base64-encoded 32-byte key.");
        }
        if (bytes.length != 32 || expirationSeconds <= 0) {
            throw new IllegalStateException("Configure a 32-byte JWT_SECRET and a positive token lifetime.");
        }
        this.expirationSeconds = expirationSeconds;
        this.issuer = databaseUrl.matches("jdbc:mysql://[^/]+/stockflow_mini_test(?:[?].*)?")
                ? "stockflow-test" : "stockflow";
        var key = new SecretKeySpec(bytes, "HmacSHA256");
        java.util.Arrays.fill(bytes, (byte) 0);
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                new JwtIssuerValidator(issuer), new JwtTimestampValidator(Duration.ZERO), jwt ->
                jwt.getSubject() != null && jwt.getSubject().matches("[1-9][0-9]{0,18}") && jwt.getIssuedAt() != null
                        && !jwt.getIssuedAt().isAfter(Instant.now()) && jwt.getExpiresAt() != null
                        && jwt.getExpiresAt().isAfter(jwt.getIssuedAt()) && jwt.getId() != null
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token"))));
    }

    JwtDecoder decoder() { return decoder; }

    LoginResponse issue(AuthenticatedUser user, long tokenVersion) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer(issuer).subject(user.id().toString())
                .issuedAt(now).expiresAt(now.plusSeconds(expirationSeconds)).id(UUID.randomUUID().toString())
                .claim("ver", tokenVersion).build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return new LoginResponse(token, "Bearer", expirationSeconds, user);
    }
}
