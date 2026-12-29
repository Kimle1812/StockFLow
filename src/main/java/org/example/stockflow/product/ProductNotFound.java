package org.example.stockflow.product;

public final class ProductNotFound extends RuntimeException {
    ProductNotFound() {
        super("Không tìm thấy sản phẩm.");
    }
}
