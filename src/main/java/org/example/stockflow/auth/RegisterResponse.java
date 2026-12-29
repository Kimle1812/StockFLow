package org.example.stockflow.auth;

public record RegisterResponse(String message, RegisteredUser data) {
    public record RegisteredUser(Long id, String fullName, String email, String role, String status) {}
}
