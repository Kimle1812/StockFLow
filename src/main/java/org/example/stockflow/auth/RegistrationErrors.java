package org.example.stockflow.auth;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice(assignableTypes = AuthController.class)
class RegistrationErrors {
    record ErrorResponse(String code, String message, Map<String, String> errors) {}

    @ExceptionHandler(RegistrationException.class)
    ResponseEntity<ErrorResponse> registrationError(RegistrationException error) {
        return ResponseEntity.status(error.status).body(new ErrorResponse(error.code, error.getMessage(),
                error.field == null ? Map.of() : Map.of(error.field, error.getMessage())));
    }

    @ExceptionHandler(RegistrationException.InvalidSetupCode.class)
    ResponseEntity<ErrorResponse> invalidCode() {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new ErrorResponse(
                "INVALID_SETUP_CODE", "Mã thiết lập không hợp lệ.", Map.of("setupCode", "Mã thiết lập không hợp lệ.")));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorResponse> validation(MethodArgumentNotValidException error) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (var field : error.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(field.getField(), switch (field.getField()) {
                case "fullName" -> "Họ và tên phải từ 2 đến 100 ký tự.";
                case "email" -> "Vui lòng nhập email hợp lệ.";
                case "password" -> "Mật khẩu phải từ 8 đến 72 ký tự.";
                case "confirmPassword" -> "Vui lòng xác nhận mật khẩu.";
                case "agreeTerms" -> "Vui lòng đồng ý với điều khoản.";
                case "setupCode" -> "Vui lòng nhập mã thiết lập hợp lệ.";
                default -> "Giá trị không hợp lệ.";
            });
        }
        return ResponseEntity.badRequest().body(new ErrorResponse("VALIDATION_ERROR", "Dữ liệu đăng ký không hợp lệ.", fields));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorResponse> invalidBody() {
        return ResponseEntity.badRequest().body(new ErrorResponse("VALIDATION_ERROR", "Dữ liệu đăng ký không hợp lệ.", Map.of()));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ErrorResponse> constraintError(DataIntegrityViolationException error) {
        var cause = error.getMostSpecificCause();
        if (cause instanceof java.sql.SQLIntegrityConstraintViolationException
                && cause.getMessage() != null && cause.getMessage().contains("uk_users_email")) {
            return registrationError(new RegistrationException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL",
                    "Email đã được sử dụng.", "email"));
        }
        return unexpectedError();
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorResponse> unexpectedError() {
        return ResponseEntity.internalServerError().body(new ErrorResponse("SERVER_ERROR",
                "Không thể hoàn tất đăng ký. Vui lòng thử lại sau.", Map.of()));
    }
}
