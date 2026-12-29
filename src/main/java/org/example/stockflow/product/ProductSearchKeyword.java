package org.example.stockflow.product;

import java.util.regex.Pattern;

final class ProductSearchKeyword {
    private static final Pattern EDGE_WHITESPACE = Pattern.compile("^[\\s\\p{Z}\\uFEFF]+|[\\s\\p{Z}\\uFEFF]+$");

    private ProductSearchKeyword() {}

    static String containsPattern(String keyword) {
        if (keyword == null) return null;
        String trimmed = EDGE_WHITESPACE.matcher(keyword).replaceAll("");
        if (trimmed.isEmpty()) return null;
        if (trimmed.codePointCount(0, trimmed.length()) > 100) throw new InvalidProductKeyword();
        return "%" + trimmed.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}
