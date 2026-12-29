package org.example.stockflow.category;

public final class CategoryNotFound extends RuntimeException {
    CategoryNotFound() {
        super("Danh mục không còn tồn tại.");
    }
}
