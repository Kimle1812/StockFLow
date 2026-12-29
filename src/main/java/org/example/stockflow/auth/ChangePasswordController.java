package org.example.stockflow.auth;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth/change-password")
class ChangePasswordController {
    private final AuthService auth;

    ChangePasswordController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping
    ResponseEntity<Map<String, String>> change(@AuthenticationPrincipal AuthenticatedUser user,
                                                @Valid @RequestBody ChangePassword request) {
        auth.changePassword(user, request);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("message", "Đổi mật khẩu thành công. Vui lòng đăng nhập lại."));
    }

    record ChangePassword(
            @NotBlank @Size(max = PasswordPolicy.MAX_BCRYPT_BYTES) String currentPassword,
            @NotBlank @Size(min = PasswordPolicy.MIN_LENGTH, max = PasswordPolicy.MAX_BCRYPT_BYTES) String newPassword,
            @NotBlank @Size(max = PasswordPolicy.MAX_BCRYPT_BYTES) String confirmPassword
    ) {
        @JsonAnySetter
        public void rejectUnknownField(String name, Object value) {
            throw new IllegalArgumentException("Unsupported password change field");
        }

        @Override
        public String toString() {
            return "ChangePassword[redacted]";
        }
    }
}
