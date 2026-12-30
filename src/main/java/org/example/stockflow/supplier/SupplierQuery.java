package org.example.stockflow.supplier;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.util.MultiValueMap;

record SupplierQuery(String pattern, SupplierStatus status, PageRequest page) {
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "createdAt", "id");

    static SupplierQuery parse(MultiValueMap<String, String> params, boolean admin) {
        if (params.containsKey("sort")) throw SupplierDetailException.invalidQuery("sort");
        String keyword = CreateSupplierRequest.normalize(single(params, "keyword"));
        if (keyword != null && keyword.codePointCount(0, keyword.length()) > 100) {
            throw SupplierDetailException.invalidQuery("keyword");
        }
        String rawStatus = single(params, "status");
        SupplierStatus status;
        try {
            status = rawStatus == null ? null : SupplierStatus.valueOf(rawStatus);
        } catch (IllegalArgumentException error) {
            throw SupplierDetailException.invalidQuery("status");
        }
        int page = number(params, "page", 0);
        int size = number(params, "size", 10);
        if (size < 1 || size > 100) throw SupplierDetailException.invalidQuery("size");
        if ((long) page * size > Integer.MAX_VALUE) throw SupplierDetailException.invalidQuery("page");

        if (!admin) {
            if (status == SupplierStatus.INACTIVE) throw SupplierDetailException.inactiveForbidden();
            status = SupplierStatus.ACTIVE;
        }
        String pattern = keyword == null ? null : "%" + keyword.replace("!", "!!")
                .replace("%", "!%").replace("_", "!_") + "%";
        return new SupplierQuery(pattern, status, PageRequest.of(page, size, NEWEST_FIRST));
    }

    private static String single(MultiValueMap<String, String> params, String key) {
        var values = params.get(key);
        if (values == null) return null;
        if (values.size() != 1) throw SupplierDetailException.invalidQuery(key);
        return values.get(0);
    }

    private static int number(MultiValueMap<String, String> params, String key, int fallback) {
        String value = single(params, key);
        if (value == null) return fallback;
        if (!value.matches("[0-9]+")) throw SupplierDetailException.invalidQuery(key);
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException error) {
            throw SupplierDetailException.invalidQuery(key);
        }
    }
}
