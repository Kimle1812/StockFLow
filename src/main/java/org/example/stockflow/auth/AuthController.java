package org.example.stockflow.auth;

import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService service;
    private final LoginAttemptLimiter registrationLimiter = new LoginAttemptLimiter(30);

    AuthController(AuthService service) {
        this.service = service;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public RegisterResponse register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        if (!registrationLimiter.reserve(http.getRemoteAddr(), "registration")) {
            throw new RegistrationException(HttpStatus.TOO_MANY_REQUESTS, "REGISTRATION_RATE_LIMITED", "Bạn đã gửi quá nhiều yêu cầu đăng ký.");
        }
        return service.register(request);
    }
}
