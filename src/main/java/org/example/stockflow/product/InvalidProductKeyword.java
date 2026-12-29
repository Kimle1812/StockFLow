package org.example.stockflow.product;

public final class InvalidProductKeyword extends RuntimeException {
    InvalidProductKeyword() {
        super("Từ khóa tìm kiếm tối đa 100 ký tự.");
    }
}
