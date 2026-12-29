package org.example.stockflow.auth;

import com.fasterxml.jackson.annotation.JsonIgnore;

public record AuthenticatedUser(Long id, String fullName, String email, String role, @JsonIgnore long tokenVersion) {
    static AuthenticatedUser from(User user) {
        return new AuthenticatedUser(user.getId(), user.getFullName(), user.getEmail(),
                user.getRole().getName().name(), user.getTokenVersion());
    }
}
