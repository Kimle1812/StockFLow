package org.example.stockflow.auth;

import java.nio.charset.StandardCharsets;

final class PasswordPolicy {
    static final int MIN_LENGTH = 8;
    static final int MAX_BCRYPT_BYTES = 72;

    private PasswordPolicy() {}

    static boolean exceedsBcryptLimit(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > MAX_BCRYPT_BYTES;
    }
}
