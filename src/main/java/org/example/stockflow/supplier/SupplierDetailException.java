package org.example.stockflow.supplier;

import org.springframework.http.HttpStatus;

public final class SupplierDetailException extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    private SupplierDetailException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    static SupplierDetailException invalidId() {
        return new SupplierDetailException(HttpStatus.BAD_REQUEST, "INVALID_PARAMETER", "Thông tin nhà cung cấp không hợp lệ.");
    }

    static SupplierDetailException invalidQuery(String field) {
        return new SupplierDetailException(HttpStatus.BAD_REQUEST, "INVALID_PARAMETER", "Tham số " + field + " không hợp lệ.");
    }

    static SupplierDetailException inactiveForbidden() {
        return new SupplierDetailException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền xem nhà cung cấp ngừng sử dụng.");
    }

    static SupplierDetailException notFound() {
        return new SupplierDetailException(HttpStatus.NOT_FOUND, "SUPPLIER_NOT_FOUND", "Không tìm thấy nhà cung cấp.");
    }

    public HttpStatus status() { return status; }

    public String code() { return code; }
}
