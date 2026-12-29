package org.example.stockflow.product;

import java.util.List;
import java.util.Objects;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import org.example.stockflow.auth.AuthenticatedUser;
import org.example.stockflow.category.CategoryRepository;
import org.example.stockflow.category.CategoryStatus;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ProductService {
    private final ProductRepository products;
    private final CategoryRepository categories;

    ProductService(ProductRepository products, CategoryRepository categories) {
        this.products = products;
        this.categories = categories;
    }

    @Transactional
    public ProductResponse createProduct(CreateProductRequest request) {
        if (products.existsByCode(request.code())) throw ProductCreationException.duplicateCode();
        var category = categories.lockById(request.categoryId()).orElseThrow(ProductCreationException::categoryNotFound);
        if (category.getStatus() != CategoryStatus.ACTIVE) throw ProductCreationException.categoryInactive();
        var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
        try {
            return ProductResponse.from(products.saveAndFlush(new Product(request, category, now)));
        } catch (DataIntegrityViolationException error) {
            if (error.getMostSpecificCause() instanceof SQLException sql && sql.getErrorCode() == 1062
                    && sql.getMessage() != null && (sql.getMessage().endsWith("for key 'products.uk_products_code'")
                    || sql.getMessage().endsWith("for key 'uk_products_code'"))) {
                throw ProductCreationException.duplicateCode();
            }
            throw error;
        }
    }

    @Transactional(readOnly = true)
    public ProductPageResponse list(AuthenticatedUser user, ProductFilters filters, Pageable pageable) {
        var scope = filters.status();
        if (visibleStatus(user) != null) {
            if (scope == ProductStatus.INACTIVE) throw ProductFilterException.inactiveForbidden();
            scope = ProductStatus.ACTIVE;
        }
        return ProductPageResponse.from(products.searchByVisibility(scope, filters.categoryId(), filters.pattern(), pageable)
                .map(ProductResponse::from));
    }

    @Transactional(readOnly = true)
    public boolean codeExists(String code) {
        if (!code.matches("[A-Z0-9_-]{1,30}")) throw ProductFilterException.invalid("code");
        return products.existsByCode(code);
    }

    @Transactional(readOnly = true)
    public List<ProductCategoryOption> categoryOptions(AuthenticatedUser user) {
        return visibleStatus(user) == null ? products.adminCategoryOptions() : products.staffCategoryOptions();
    }

    @Transactional(readOnly = true)
    public ProductStatistics statistics(AuthenticatedUser user) {
        long active = products.countByStatus(ProductStatus.ACTIVE);
        if (visibleStatus(user) != null) return new ProductStatistics(active, active, null);
        long inactive = products.countByStatus(ProductStatus.INACTIVE);
        return new ProductStatistics(active + inactive, active, inactive);
    }

    @Transactional(readOnly = true)
    public ProductResponse getProductById(long id, AuthenticatedUser user, boolean includeCategoryStatus) {
        var scope = visibleStatus(user);
        return products.findVisibleById(id, scope)
                .map(product -> ProductResponse.from(product, includeCategoryStatus && scope == null))
                .orElseThrow(ProductNotFound::new);
    }

    @Transactional
    public ProductResponse updateProduct(long id, UpdateProductRequest request) {
        var product = products.lockById(id).orElseThrow(ProductNotFound::new);
        var category = product.getCategory();
        boolean categoryChanged = !Objects.equals(category.getId(), request.categoryId());
        if (categoryChanged) {
            category = categories.lockById(request.categoryId()).orElseThrow(ProductCreationException::categoryNotFound);
            if (category.getStatus() != CategoryStatus.ACTIVE) throw ProductCreationException.categoryInactive();
        }
        int minimumStock = request.minimumStock() == null ? product.getMinimumStock() : request.minimumStock();
        boolean changed = categoryChanged || product.getMinimumStock() != minimumStock || !product.getName().equals(request.name())
                || !product.getUnit().equals(request.unit())
                || product.getPurchasePrice().compareTo(request.purchasePrice()) != 0
                || product.getSellingPrice().compareTo(request.sellingPrice()) != 0
                || !Objects.equals(product.getDescription(), request.description());
        if (changed) {
            var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
            product.updateDetails(request, category, minimumStock, now);
            products.flush();
        }
        return ProductResponse.from(product);
    }

    @Transactional
    public ProductResponse updateStatus(long id, ProductStatus target) {
        var product = products.lockById(id).orElseThrow(ProductNotFound::new);
        if (product.getStatus() != target) {
            var now = LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS);
            product.changeStatus(target, now);
            products.flush();
        }
        return ProductResponse.from(product);
    }

    private static ProductStatus visibleStatus(AuthenticatedUser user) {
        return "ADMIN".equals(user.role()) ? null : ProductStatus.ACTIVE;
    }
}
