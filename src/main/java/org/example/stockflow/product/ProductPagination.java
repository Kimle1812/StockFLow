package org.example.stockflow.product;

import java.util.List;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

final class ProductPagination {
    private static final Set<String> SORT_FIELDS = Set.of("createdAt", "code", "name", "purchasePrice", "sellingPrice");

    private ProductPagination() {}

    static PageRequest parse(String page, String size, List<String> sort) {
        int number = parseNumber(page, "page", 0);
        int length = parseNumber(size, "size", 10);
        if (length < 1 || length > 100) throw ProductFilterException.invalid("size");
        if ((long) number * length > Integer.MAX_VALUE) throw ProductFilterException.invalid("page");
        String criterion = sort == null ? "createdAt,desc" : sort.size() == 1 ? sort.get(0) : "";
        String[] parts = criterion.split(",", -1);
        if (parts.length != 2 || !SORT_FIELDS.contains(parts[0])
                || !("asc".equals(parts[1]) || "desc".equals(parts[1]))) {
            throw ProductFilterException.invalid("sort");
        }
        Sort.Direction direction = "asc".equals(parts[1]) ? Sort.Direction.ASC : Sort.Direction.DESC;
        return PageRequest.of(number, length, Sort.by(new Sort.Order(direction, parts[0]), Sort.Order.desc("id")));
    }

    private static int parseNumber(String value, String field, int fallback) {
        if (value == null) return fallback;
        if (!value.matches("[0-9]+")) throw ProductFilterException.invalid(field);
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException ignored) {
            throw ProductFilterException.invalid(field);
        }
    }
}
