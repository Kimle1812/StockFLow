package org.example.stockflow.category;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.NotBlank;
import org.hibernate.validator.constraints.CodePointLength;

record UpdateCategoryRequest(
        @NotBlank @CodePointLength(max = 100) String name,
        @CodePointLength(max = 500) String description
) {
    UpdateCategoryRequest {
        name = CategoryText.trim(name);
        description = CategoryText.optional(description);
    }

    @JsonAnySetter
    public void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported category field");
    }
}
