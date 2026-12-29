package org.example.stockflow.product;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.example.stockflow.category.CategoryStatus;

record ProductResponse(long id, String code, String name, long categoryId, String categoryName, String unit,
                       BigDecimal purchasePrice, BigDecimal sellingPrice, int minimumStock, String description,
                       ProductStatus status, LocalDateTime createdAt, LocalDateTime updatedAt,
                       @JsonInclude(JsonInclude.Include.NON_NULL) CategoryStatus categoryStatus) {
    static ProductResponse from(Product product) {
        return from(product, false);
    }

    static ProductResponse from(Product product, boolean includeCategoryStatus) {
        var category = product.getCategory();
        return new ProductResponse(product.getId(), product.getCode(), product.getName(), category.getId(),
                category.getName(), product.getUnit(), product.getPurchasePrice(), product.getSellingPrice(),
                product.getMinimumStock(), product.getDescription(), product.getStatus(), product.getCreatedAt(), product.getUpdatedAt(),
                includeCategoryStatus ? category.getStatus() : null);
    }
}
