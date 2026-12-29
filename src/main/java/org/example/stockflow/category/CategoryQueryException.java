package org.example.stockflow.category;

import org.springframework.http.HttpStatus;

public final class CategoryQueryException extends RuntimeException {
    private final HttpStatus status;

    private CategoryQueryException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    static CategoryQueryException invalid(String parameter) {
        return new CategoryQueryException(HttpStatus.BAD_REQUEST, "Tham số " + parameter + " không hợp lệ.");
    }

    static CategoryQueryException inactiveForbidden() {
        return new CategoryQueryException(HttpStatus.FORBIDDEN, "Bạn không có quyền xem danh mục ngừng sử dụng.");
    }

    public HttpStatus status() { return status; }
}
