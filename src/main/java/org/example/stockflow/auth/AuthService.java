package org.example.stockflow.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.LocalDateTime;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final int MAX_FAILED_ATTEMPTS = 5;
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder encoder;
    private final String setupCode;

    AuthService(JdbcTemplate jdbc, UserRepository users, RoleRepository roles,
                PasswordEncoder encoder, @Value("${ADMIN_SETUP_CODE:}") String setupCode) {
        this.jdbc = jdbc;
        this.users = users;
        this.roles = roles;
        this.encoder = encoder;
        this.setupCode = setupCode;
    }

    @Transactional(noRollbackFor = RegistrationException.InvalidSetupCode.class)
    public RegisterResponse register(RegisterRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Mật khẩu xác nhận không khớp.", "confirmPassword");
        }
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Mật khẩu không được vượt quá 72 byte UTF-8.", "password");
        }

        BootstrapState state = jdbc.queryForObject(
                "SELECT consumed, failed_attempts, blocked_until FROM admin_bootstrap WHERE id = 1 FOR UPDATE",
                (rs, row) -> new BootstrapState(rs.getBoolean(1), rs.getInt(2), rs.getObject(3, LocalDateTime.class)));
        if (state.consumed()) {
            throw new RegistrationException(HttpStatus.CONFLICT, "REGISTRATION_CLOSED", "Đăng ký đã đóng.");
        }
        if (setupCode.isBlank()) {
            throw new RegistrationException(HttpStatus.SERVICE_UNAVAILABLE, "SETUP_UNAVAILABLE",
                    "Khởi tạo quản trị chưa được cấu hình.");
        }

        var now = LocalDateTime.now(Clock.systemUTC());
        if (state.blockedUntil() != null && state.blockedUntil().isAfter(now)) {
            throw new RegistrationException(HttpStatus.TOO_MANY_REQUESTS, "SETUP_RATE_LIMITED",
                    "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.");
        }
        if (!MessageDigest.isEqual(setupCode.getBytes(StandardCharsets.UTF_8),
                request.setupCode().getBytes(StandardCharsets.UTF_8))) {
            int failures = state.blockedUntil() == null ? state.failedAttempts() + 1 : 1;
            jdbc.update("UPDATE admin_bootstrap SET failed_attempts = ?, blocked_until = ? WHERE id = 1",
                    failures, failures >= MAX_FAILED_ATTEMPTS ? now.plusMinutes(5) : null);
            throw new RegistrationException.InvalidSetupCode();
        }

        if (users.existsByEmail(request.email())) {
            throw new RegistrationException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL",
                    "Email đã được sử dụng.", "email");
        }
        Role role = roles.findByName(Role.Name.ADMIN).orElseThrow();
        User user = users.saveAndFlush(new User(request.fullName(), request.email(),
                encoder.encode(request.password()), role, now));
        jdbc.update("UPDATE admin_bootstrap SET consumed = TRUE, failed_attempts = 0, blocked_until = NULL WHERE id = 1");

        return new RegisterResponse("Đăng ký tài khoản thành công.",
                new RegisterResponse.RegisteredUser(user.getId(), request.fullName(), request.email(), role.getName().name()));
    }

    private record BootstrapState(boolean consumed, int failedAttempts, LocalDateTime blockedUntil) {}
}
