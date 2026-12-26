package org.example.stockflow.auth;

import org.springframework.http.HttpStatus;

final class RegistrationException extends RuntimeException {
    final HttpStatus status;
    final String code;
    final String field;

    RegistrationException(HttpStatus status, String code, String message) {
        this(status, code, message, null);
    }

    RegistrationException(HttpStatus status, String code, String message, String field) {
        super(message);
        this.status = status;
        this.code = code;
        this.field = field;
    }

    // Committing this rejection preserves the failed-attempt count.
    static final class InvalidSetupCode extends RuntimeException {}
}
