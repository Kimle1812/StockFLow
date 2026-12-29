package org.example.stockflow.auth;

import jakarta.validation.constraints.*;
import java.util.Locale;

public record RegisterRequest(
        @NotBlank @Size(min = 2, max = 100) String fullName,
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank @Size(min = PasswordPolicy.MIN_LENGTH, max = PasswordPolicy.MAX_BCRYPT_BYTES) String password,
        @NotBlank @Size(max = PasswordPolicy.MAX_BCRYPT_BYTES) String confirmPassword,
        @NotNull @AssertTrue Boolean agreeTerms
) {
    public RegisterRequest {
        fullName = fullName == null ? null : fullName.strip();
        email = email == null ? null : email.strip().toLowerCase(Locale.ROOT);
    }

    @Override
    public String toString() {
        return "RegisterRequest[redacted]";
    }
}
