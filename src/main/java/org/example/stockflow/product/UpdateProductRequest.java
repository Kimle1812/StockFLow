package org.example.stockflow.product;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import org.hibernate.validator.constraints.CodePointLength;

record UpdateProductRequest(
        @JsonDeserialize(using = CreateProductRequest.Text.class) @NotBlank @CodePointLength(max = 150) String name,
        @JsonDeserialize(using = CreateProductRequest.Id.class) @NotNull @Positive Long categoryId,
        @JsonDeserialize(using = CreateProductRequest.Text.class) @NotBlank @CodePointLength(max = 30) String unit,
        @JsonDeserialize(using = CreateProductRequest.Price.class) @NotNull @DecimalMin("0") @Digits(integer = 13, fraction = 2) BigDecimal purchasePrice,
        @JsonDeserialize(using = CreateProductRequest.Price.class) @NotNull @DecimalMin("0") @Digits(integer = 13, fraction = 2) BigDecimal sellingPrice,
        @JsonDeserialize(using = CreateProductRequest.Text.class) @CodePointLength(max = 500) String description,
        @JsonDeserialize(using = MinimumStockDeserializer.class) @PositiveOrZero Integer minimumStock
) {
    UpdateProductRequest {
        name = CreateProductRequest.trim(name);
        unit = CreateProductRequest.trim(unit);
        description = CreateProductRequest.normalizeDescription(description);
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported product field");
    }
}
