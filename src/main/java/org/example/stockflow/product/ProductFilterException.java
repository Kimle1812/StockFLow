package org.example.stockflow.product;

import org.springframework.http.HttpStatus;

public final class ProductFilterException extends RuntimeException {
    private final HttpStatus status;
    private final String field;

    private ProductFilterException(HttpStatus status, String field, String message) {
        super(message);
        this.status = status;
        this.field = field;
    }

    static ProductFilterException invalid(String field) {
        return new ProductFilterException(HttpStatus.BAD_REQUEST, field, "Tham số " + field + " không hợp lệ.");
    }

    static ProductFilterException inactiveForbidden() {
        return new ProductFilterException(HttpStatus.FORBIDDEN, "status",
                "Bạn không có quyền xem sản phẩm ngừng kinh doanh.");
    }

    public HttpStatus status() { return status; }
    public String field() { return field; }
}
