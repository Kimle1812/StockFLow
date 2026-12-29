package org.example.stockflow.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.authentication.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

@RestController
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@RequestMapping("/api/v1/auth")
class LoginController {
    private final AuthenticationManager authentication;
    private final JwtService tokens;
    private final LoginAttemptLimiter limiter;
    private final AuthService authService;

    LoginController(AuthenticationManager authentication, JwtService tokens, LoginAttemptLimiter limiter,
                    AuthService authService) {
        this.authentication = authentication;
        this.tokens = tokens;
        this.limiter = limiter;
        this.authService = authService;
    }

    @PostMapping("/login")
    ResponseEntity<?> login(@Valid @RequestBody LoginRequest form, HttpServletRequest request) {
        if (form.password().getBytes(StandardCharsets.UTF_8).length > 72) return validationError();
        String source = request.getRemoteAddr();
        if (!limiter.reserve(source, form.email())) {
            return error(HttpStatus.TOO_MANY_REQUESTS, "LOGIN_RATE_LIMITED", "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.");
        }
        try {
            var result = authentication.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(form.email(), form.password()));
            limiter.authenticated(source, form.email());
            var principal = (StockFlowUserDetailsService.LoginPrincipal) result.getPrincipal();
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(tokens.issue(principal.user(), principal.tokenVersion()));
        } catch (StockFlowUserDetailsService.InactiveAccount inactive) {
            String message = switch (inactive.status) {
                case PENDING -> "Tài khoản đang chờ quản trị viên phê duyệt.";
                case REJECTED -> "Yêu cầu đăng ký tài khoản đã bị từ chối. Vui lòng liên hệ quản trị viên.";
                case LOCKED -> "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.";
                case ACTIVE -> "Tài khoản không hoạt động.";
            };
            return error(HttpStatus.FORBIDDEN, "ACCOUNT_" + inactive.status.name(), message);
        } catch (BadCredentialsException ignored) {
            return error(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.");
        }
    }

    @GetMapping("/me")
    ResponseEntity<AuthenticatedUser> me(@AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(user);
    }

    @PostMapping("/logout")
    ResponseEntity<Map<String, String>> logout(@AuthenticationPrincipal AuthenticatedUser user) {
        if (!authService.logout(user)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).cacheControl(CacheControl.noStore())
                    .header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
                    .body(Map.of("code", "UNAUTHENTICATED", "message", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("message", "Đăng xuất thành công."));
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    ResponseEntity<Map<String, String>> validationError() {
        return error(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Email hoặc mật khẩu không hợp lệ.");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<Map<String, String>> serverError() {
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "SERVER_ERROR", "Không thể xử lý yêu cầu. Vui lòng thử lại sau.");
    }

    private ResponseEntity<Map<String, String>> error(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .body(Map.of("code", code, "message", message));
    }
}
