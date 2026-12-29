package org.example.stockflow.auth;

import java.time.Clock;
import java.time.LocalDateTime;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder encoder;
    private final PasswordAttemptLimiter passwordAttempts;

    AuthService(UserRepository users, RoleRepository roles, PasswordEncoder encoder, PasswordAttemptLimiter passwordAttempts) {
        this.users = users;
        this.roles = roles;
        this.encoder = encoder;
        this.passwordAttempts = passwordAttempts;
    }

    @Transactional
    public boolean logout(AuthenticatedUser user) {
        return users.advanceTokenVersion(user.id(), user.tokenVersion(), User.Status.ACTIVE) == 1;
    }

    @Transactional
    public void changePassword(AuthenticatedUser principal, ChangePasswordController.ChangePassword request) {
        if (PasswordPolicy.exceedsBcryptLimit(request.currentPassword())) {
            throw passwordError("PASSWORD_POLICY_VIOLATION", "Mật khẩu không được vượt quá 72 byte UTF-8.", "currentPassword");
        }
        if (PasswordPolicy.exceedsBcryptLimit(request.newPassword())) {
            throw passwordError("PASSWORD_POLICY_VIOLATION", "Mật khẩu không được vượt quá 72 byte UTF-8.", "newPassword");
        }
        if (!request.newPassword().equals(request.confirmPassword())) {
            throw passwordError("PASSWORD_CONFIRMATION_MISMATCH", "Mật khẩu xác nhận không khớp.", "confirmPassword");
        }

        var user = users.lockById(principal.id())
                .filter(account -> account.isActive() && account.getTokenVersion() == principal.tokenVersion())
                .orElseThrow(AuthService::invalidSession);
        if (!passwordAttempts.allows(user.getId())) {
            throw new RegistrationException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS",
                    "Bạn đã thử mật khẩu hiện tại quá nhiều lần. Vui lòng thử lại sau.");
        }
        if (!encoder.matches(request.currentPassword(), user.getPasswordHash())) {
            passwordAttempts.failed(user.getId());
            throw passwordError("INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại không chính xác.", "currentPassword");
        }
        if (encoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw passwordError("PASSWORD_UNCHANGED", "Mật khẩu mới phải khác mật khẩu hiện tại.", "newPassword");
        }
        int updated = users.changePassword(user.getId(), user.getTokenVersion(), User.Status.ACTIVE,
                encoder.encode(request.newPassword()), LocalDateTime.now(Clock.systemUTC()));
        if (updated != 1) throw invalidSession();
    }

    private static RegistrationException invalidSession() {
        return new RegistrationException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED",
                "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
    }

    private static RegistrationException passwordError(String code, String message, String field) {
        return new RegistrationException(HttpStatus.BAD_REQUEST, code, message, field);
    }

    @Transactional
    public RegisterResponse register(RegisterRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Mật khẩu xác nhận không khớp.", "confirmPassword");
        }
        if (PasswordPolicy.exceedsBcryptLimit(request.password())) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Mật khẩu không được vượt quá 72 byte UTF-8.", "password");
        }
        if (users.existsByEmail(request.email())) {
            throw new RegistrationException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL",
                    "Email đã được sử dụng.", "email");
        }
        Role role = roles.findByName(Role.Name.STAFF).orElseThrow();
        User user = users.saveAndFlush(new User(request.fullName(), request.email(),
                encoder.encode(request.password()), role, User.Status.PENDING, LocalDateTime.now(Clock.systemUTC())));
        return new RegisterResponse("Đăng ký thành công. Vui lòng chờ quản trị viên phê duyệt tài khoản.",
                new RegisterResponse.RegisteredUser(user.getId(), user.getFullName(), user.getEmail(),
                        role.getName().name(), user.getStatus().name()));
    }
}
