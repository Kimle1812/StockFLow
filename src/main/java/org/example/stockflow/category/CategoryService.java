package org.example.stockflow.category;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import org.example.stockflow.auth.AuthenticatedUser;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class CategoryService {
    private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "createdAt", "id");

    private final CategoryRepository categories;

    @Transactional
    public CategoryResponse updateStatus(long id, CategoryStatus targetStatus) {
        var category = categories.lockById(id).orElseThrow(CategoryNotFound::new);
        if (category.getStatus() != targetStatus) {
            var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
            category.changeStatus(targetStatus, now);
            categories.flush();
        }
        return CategoryResponse.from(category);
    }

    CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    @Transactional(readOnly = true)
    public CategoryPageResponse list(AuthenticatedUser user, String keyword, String status, String page, String size) {
        int pageIndex = parseNumber("page", page, 0);
        int pageSize = parseNumber("size", size, 10);
        if (pageSize < 1 || pageSize > 100) throw CategoryQueryException.invalid("size");
        if ((long) pageIndex * pageSize > Integer.MAX_VALUE) throw CategoryQueryException.invalid("page");

        var filter = parseStatus(status);
        if (!"ADMIN".equals(user.role())) {
            if (filter == CategoryStatus.INACTIVE) throw CategoryQueryException.inactiveForbidden();
            filter = CategoryStatus.ACTIVE;
        }
        String trimmed = CategoryText.optional(keyword);
        if (trimmed != null && trimmed.codePointCount(0, trimmed.length()) > 100) {
            throw CategoryQueryException.invalid("keyword");
        }
        String pattern = trimmed == null ? null : "%" + trimmed.replace("!", "!!")
                .replace("%", "!%").replace("_", "!_") + "%";
        return CategoryPageResponse.from(categories.search(filter, pattern,
                PageRequest.of(pageIndex, pageSize, NEWEST_FIRST)));
    }

    @Transactional(readOnly = true)
    public CategoryStatistics statistics(AuthenticatedUser user) {
        long active = categories.countByStatus(CategoryStatus.ACTIVE);
        if (!"ADMIN".equals(user.role())) return new CategoryStatistics(active, active, null);
        long inactive = categories.countByStatus(CategoryStatus.INACTIVE);
        return new CategoryStatistics(active + inactive, active, inactive);
    }

    private static CategoryStatus parseStatus(String status) {
        if (status == null) return null;
        try {
            return CategoryStatus.valueOf(status);
        } catch (IllegalArgumentException error) {
            throw CategoryQueryException.invalid("status");
        }
    }

    private static int parseNumber(String name, String value, int fallback) {
        if (value == null) return fallback;
        if (!value.matches("[0-9]+")) throw CategoryQueryException.invalid(name);
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException error) {
            throw CategoryQueryException.invalid(name);
        }
    }

    @Transactional
    public CategoryResponse createCategory(CreateCategoryRequest request) {
        if (categories.existsByCode(request.code())) throw CategoryConflict.duplicateCode();
        if (categories.existsByName(request.name())) throw CategoryConflict.duplicateName();

        var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
        var category = new Category(request.code(), request.name(), request.description(), now);
        try {
            return CategoryResponse.from(categories.saveAndFlush(category));
        } catch (DataIntegrityViolationException error) {
            throw CategoryConflict.fromWriteFailure(error);
        }
    }

    @Transactional
    public CategoryResponse updateCategory(long id, UpdateCategoryRequest request) {
        var category = categories.lockById(id).orElseThrow(CategoryNotFound::new);
        boolean nameChanged = !category.getName().equals(request.name());
        if (!nameChanged && Objects.equals(category.getDescription(), request.description())) {
            return CategoryResponse.from(category);
        }
        if (nameChanged && categories.existsByNameAndIdNot(request.name(), id)) {
            throw CategoryConflict.duplicateName();
        }

        var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
        category.updateDetails(request.name(), request.description(), now);
        try {
            categories.flush();
            return CategoryResponse.from(category);
        } catch (DataIntegrityViolationException error) {
            throw CategoryConflict.fromWriteFailure(error);
        }
    }
}
