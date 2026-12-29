package org.example.stockflow.product;

import java.util.List;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.example.stockflow.auth.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {
    private final ProductService products;

    ProductController(ProductService products) {
        this.products = products;
    }

    @GetMapping
    ProductPageResponse list(@AuthenticationPrincipal AuthenticatedUser user,
                               @RequestParam(required = false) String keyword,
                               @RequestParam(required = false) String categoryId,
                               @RequestParam(required = false) String status,
                               @RequestParam MultiValueMap<String, String> params) {
        return products.list(user, ProductFilters.parse(keyword, categoryId, status),
                ProductPagination.parse(params.getFirst("page"), params.getFirst("size"), params.get("sort")));
    }

    @GetMapping("/code-exists")
    boolean codeExists(@RequestParam(defaultValue = "") String code) {
        return products.codeExists(code);
    }

    @GetMapping("/filter-options/categories")
    List<ProductCategoryOption> categoryOptions(@AuthenticationPrincipal AuthenticatedUser user) {
        return products.categoryOptions(user);
    }

    @GetMapping("/statistics")
    ProductStatistics statistics(@AuthenticationPrincipal AuthenticatedUser user) {
        return products.statistics(user);
    }

    @GetMapping("/{id}")
    ProductResponse detail(@PathVariable @Positive long id, @AuthenticationPrincipal AuthenticatedUser user,
                           @RequestParam(defaultValue = "false") boolean includeCategoryStatus) {
        return products.getProductById(id, user, includeCategoryStatus);
    }

    @PostMapping
    ResponseEntity<ProductResponse> create(@Valid @RequestBody CreateProductRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(products.createProduct(request));
    }

    @PutMapping("/{id}")
    ProductResponse update(@PathVariable @Positive long id, @Valid @RequestBody UpdateProductRequest request) {
        return products.updateProduct(id, request);
    }

    @PatchMapping("/{id}/status")
    ProductResponse updateStatus(@PathVariable @Positive long id, @Valid @RequestBody UpdateProductStatusRequest request) {
        return products.updateStatus(id, request.targetStatus());
    }
}
