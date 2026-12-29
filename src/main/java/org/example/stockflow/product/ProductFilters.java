package org.example.stockflow.product;

record ProductFilters(String pattern, Long categoryId, ProductStatus status) {
    static ProductFilters parse(String keyword, String categoryId, String status) {
        return new ProductFilters(ProductSearchKeyword.containsPattern(keyword), parseCategory(categoryId),
                parseStatus(status));
    }

    private static Long parseCategory(String value) {
        if (value == null) return null;
        if (!value.matches("[0-9]+")) throw ProductFilterException.invalid("categoryId");
        try {
            long id = Long.parseLong(value);
            if (id > 0) return id;
        } catch (NumberFormatException ignored) {
            // The value is outside the range of a Java long.
        }
        throw ProductFilterException.invalid("categoryId");
    }

    private static ProductStatus parseStatus(String value) {
        if (value == null) return null;
        try {
            return ProductStatus.valueOf(value);
        } catch (IllegalArgumentException ignored) {
            throw ProductFilterException.invalid("status");
        }
    }
}
