package org.example.stockflow.category;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.example.stockflow.auth.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/categories")
public class CategoryController {
    private final CategoryService categories;

    CategoryController(CategoryService categories) {
        this.categories = categories;
    }

    @GetMapping
    CategoryPageResponse list(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) String keyword, @RequestParam(required = false) String status,
            @RequestParam(required = false) String page, @RequestParam(required = false) String size) {
        return categories.list(user, keyword, status, page, size);
    }

    @GetMapping("/statistics")
    CategoryStatistics statistics(@AuthenticationPrincipal AuthenticatedUser user) {
        return categories.statistics(user);
    }

    @PostMapping
    ResponseEntity<CategoryResponse> create(@Valid @RequestBody CreateCategoryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(categories.createCategory(request));
    }

    @PutMapping("/{id}")
    CategoryResponse update(@PathVariable @Positive long id, @Valid @RequestBody UpdateCategoryRequest request) {
        return categories.updateCategory(id, request);
    }

    @PatchMapping("/{id}/status")
    CategoryResponse updateStatus(@PathVariable @Positive long id, @RequestBody UpdateCategoryStatusRequest request) {
        return categories.updateStatus(id, request.targetStatus());
    }
}
