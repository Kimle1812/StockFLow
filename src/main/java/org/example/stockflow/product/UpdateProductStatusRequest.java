package org.example.stockflow.product;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

record UpdateProductStatusRequest(
        @JsonDeserialize(using = CreateProductRequest.Text.class)
        @NotNull @Pattern(regexp = "ACTIVE|INACTIVE") String status
) {
    ProductStatus targetStatus() {
        return ProductStatus.valueOf(status);
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported product status field");
    }
}
