package org.example.stockflow.auth;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;
import org.example.stockflow.category.CategoryConflict;
import org.example.stockflow.category.CategoryController;
import org.example.stockflow.category.CategoryNotFound;
import org.example.stockflow.category.CategoryQueryException;
import org.example.stockflow.product.ProductController;
import org.example.stockflow.product.InvalidProductKeyword;
import org.example.stockflow.product.ProductFilterException;
import org.example.stockflow.product.ProductCreationException;
import org.example.stockflow.supplier.SupplierCodeConflict;
import org.example.stockflow.supplier.SupplierController;
import org.example.stockflow.supplier.SupplierDetailException;
import org.example.stockflow.product.ProductNotFound;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.validation.FieldError;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.web.method.annotation.HandlerMethodValidationException;

@RestControllerAdvice(assignableTypes = {AuthController.class, StaffAccountController.class, ProfileController.class,
        ChangePasswordController.class, CategoryController.class, ProductController.class, SupplierController.class})
class RegistrationErrors {
    record ErrorResponse(String code, String message, Map<String, String> errors) {}

    @ExceptionHandler(ProductFilterException.class)
    ResponseEntity<ErrorResponse> productFilterError(ProductFilterException error) {
        String code = error.status() == HttpStatus.FORBIDDEN ? "FORBIDDEN" : "INVALID_PARAMETER";
        return ResponseEntity.status(error.status()).body(new ErrorResponse(code, error.getMessage(),
                Map.of(error.field(), error.getMessage())));
    }

    @ExceptionHandler(InvalidProductKeyword.class)
    ResponseEntity<ErrorResponse> invalidProductKeyword(InvalidProductKeyword error) {
        return ResponseEntity.badRequest().body(new ErrorResponse("INVALID_PARAMETER", error.getMessage(),
                Map.of("keyword", error.getMessage())));
    }

    @ExceptionHandler(ProductNotFound.class)
    ResponseEntity<ErrorResponse> productNotFound(ProductNotFound error) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ErrorResponse("PRODUCT_NOT_FOUND", error.getMessage(), Map.of()));
    }

    @ExceptionHandler(ProductCreationException.class)
    ResponseEntity<ErrorResponse> productCreationError(ProductCreationException error) {
        return ResponseEntity.status(error.status()).body(new ErrorResponse(error.code(), error.getMessage(),
                Map.of(error.field(), error.getMessage())));
    }

    @ExceptionHandler(CategoryConflict.class)
    ResponseEntity<ErrorResponse> categoryConflict(CategoryConflict error) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ErrorResponse(error.code(), error.getMessage(),
                Map.of(error.field(), error.getMessage())));
    }

    @ExceptionHandler(SupplierCodeConflict.class)
    ResponseEntity<ErrorResponse> supplierCodeConflict(SupplierCodeConflict error) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(new ErrorResponse(
                "SUPPLIER_CODE_ALREADY_EXISTS", error.getMessage(), Map.of("code", error.getMessage())));
    }

    @ExceptionHandler(SupplierDetailException.class)
    ResponseEntity<ErrorResponse> supplierDetailError(SupplierDetailException error) {
        return ResponseEntity.status(error.status()).cacheControl(CacheControl.noStore())
                .body(new ErrorResponse(error.code(), error.getMessage(), Map.of()));
    }

    @ExceptionHandler(CategoryNotFound.class)
    ResponseEntity<ErrorResponse> categoryNotFound(CategoryNotFound error) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErrorResponse("CATEGORY_NOT_FOUND",
                error.getMessage(), Map.of()));
    }

    @ExceptionHandler(CategoryQueryException.class)
    ResponseEntity<ErrorResponse> categoryQueryError(CategoryQueryException error) {
        String code = error.status() == HttpStatus.FORBIDDEN ? "FORBIDDEN" : "INVALID_PARAMETER";
        return ResponseEntity.status(error.status()).body(new ErrorResponse(code, error.getMessage(), Map.of()));
    }

    @ExceptionHandler(RegistrationException.class)
    ResponseEntity<ErrorResponse> registrationError(RegistrationException error) {
        var response = ResponseEntity.status(error.status);
        if (error.status == HttpStatus.UNAUTHORIZED) response.header(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
        return response.body(new ErrorResponse(error.code, error.getMessage(),
                error.field == null ? Map.of() : Map.of(error.field, error.getMessage())));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorResponse> validation(MethodArgumentNotValidException error) {
        return validationFields(error.getBindingResult().getFieldErrors());
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    ResponseEntity<ErrorResponse> methodValidation(HandlerMethodValidationException error) {
        var fields = error.getParameterValidationResults().stream()
                .filter(ParameterErrors.class::isInstance).map(ParameterErrors.class::cast)
                .flatMap(result -> result.getFieldErrors().stream()).toList();
        return fields.isEmpty() ? invalidParameter() : validationFields(fields);
    }

    private ResponseEntity<ErrorResponse> validationFields(List<FieldError> errors) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (var field : errors) {
            fields.putIfAbsent(field.getField(), ("createSupplierRequest".equals(field.getObjectName())
                    || "updateSupplierRequest".equals(field.getObjectName()))
                    ? supplierValidationMessage(field.getField()) : switch (field.getField()) {
                case "fullName" -> "Họ và tên phải từ 2 đến 100 ký tự.";
                case "email" -> "Vui lòng nhập email hợp lệ.";
                case "password" -> "Mật khẩu phải từ 8 đến 72 ký tự.";
                case "newPassword" -> "Mật khẩu mới phải từ 8 đến 72 ký tự và tối đa 72 byte UTF-8.";
                case "currentPassword" -> "Vui lòng nhập mật khẩu hiện tại, tối đa 72 byte UTF-8.";
                case "confirmPassword" -> "Vui lòng xác nhận mật khẩu.";
                case "agreeTerms" -> "Vui lòng đồng ý với điều khoản.";
                case "reason" -> "Vui lòng nhập lý do từ chối, tối đa 500 ký tự.";
                case "phone" -> "Số điện thoại phải bắt đầu bằng 0 hoặc +84 và có 9 chữ số theo sau.";
                case "address" -> "Địa chỉ tối đa 255 ký tự.";
                case "code" -> "Mã gồm 1–30 ký tự ASCII: chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.";
                case "name" -> (field.getObjectName().equals("createProductRequest") || field.getObjectName().equals("updateProductRequest"))
                        ? "Tên sản phẩm bắt buộc và tối đa 150 ký tự."
                        : "Tên danh mục bắt buộc và tối đa 100 ký tự.";
                case "unit" -> "Đơn vị tính bắt buộc và tối đa 30 ký tự.";
                case "status" -> "Trạng thái phải là ACTIVE hoặc INACTIVE.";
                case "minimumStock" -> "Tồn tối thiểu phải là số nguyên từ 0 đến 2147483647.";
                case "categoryId" -> "Vui lòng chọn danh mục hợp lệ.";
                case "purchasePrice", "sellingPrice" -> "Giá phải không âm, tối đa 13 chữ số phần nguyên và 2 chữ số thập phân.";
                case "description" -> "Mô tả tối đa 500 ký tự.";
                default -> "Giá trị không hợp lệ.";
            });
        }
        return ResponseEntity.badRequest().body(new ErrorResponse("VALIDATION_ERROR", "Dữ liệu gửi lên không hợp lệ.", fields));
    }

    private String supplierValidationMessage(String field) {
        return switch (field) {
            case "code" -> "Mã gồm 1–30 ký tự ASCII: chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.";
            case "name" -> "Tên nhà cung cấp bắt buộc và tối đa 150 ký tự.";
            case "contactName" -> "Người liên hệ tối đa 100 ký tự.";
            case "phone" -> "Số điện thoại cần 7–15 chữ số và tối đa 20 ký tự.";
            case "email" -> "Email không hợp lệ hoặc vượt quá 254 ký tự.";
            case "address" -> "Địa chỉ tối đa 255 ký tự.";
            case "taxCode" -> "Mã số thuế phải có 10 hoặc 13 chữ số, có thể dùng gạch ngang trước 3 số cuối.";
            case "description" -> "Ghi chú tối đa 500 ký tự.";
            default -> "Giá trị không hợp lệ.";
        };
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ErrorResponse> invalidBody() {
        return ResponseEntity.badRequest().body(new ErrorResponse("VALIDATION_ERROR", "Dữ liệu gửi lên không hợp lệ hoặc có trường không được hỗ trợ.", Map.of()));
    }

    @ExceptionHandler(org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class)
    ResponseEntity<ErrorResponse> invalidParameter() {
        return ResponseEntity.badRequest().body(new ErrorResponse("INVALID_PARAMETER", "Tham số không hợp lệ.", Map.of()));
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
                "Không thể xử lý yêu cầu. Vui lòng thử lại sau.", Map.of()));
    }
}
