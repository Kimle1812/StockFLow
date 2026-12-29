package org.example.stockflow.auth;

public record LoginResponse(String accessToken, String tokenType, long expiresIn, AuthenticatedUser user) {
    @Override
    public String toString() { return "LoginResponse[redacted]"; }
}
