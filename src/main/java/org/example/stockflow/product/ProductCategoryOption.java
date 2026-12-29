package org.example.stockflow.product;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.example.stockflow.category.CategoryStatus;

@JsonInclude(JsonInclude.Include.NON_NULL)
record ProductCategoryOption(long id, String name, CategoryStatus status) {
    ProductCategoryOption(long id, String name) {
        this(id, name, null);
    }
}
