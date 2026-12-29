package org.example.stockflow.product;

import org.springframework.http.HttpStatus;

public final class ProductCreationException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final String field;

    private ProductCreationException(HttpStatus status, String code, String field, String message) {
        super(message);
        this.status = status;
        this.code = code;
        this.field = field;
    }

    static ProductCreationException duplicateCode() {
        return new ProductCreationException(HttpStatus.CONFLICT, "PRODUCT_CODE_ALREADY_EXISTS", "code", "Mã sản phẩm đã tồn tại.");
    }

    static ProductCreationException categoryNotFound() {
        return new ProductCreationException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "categoryId", "Danh mục không tồn tại.");
    }

    static ProductCreationException categoryInactive() {
        return new ProductCreationException(HttpStatus.CONFLICT, "CATEGORY_INACTIVE", "categoryId", "Danh mục này không còn được sử dụng.");
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public String field() { return field; }
}
