package org.example.stockflow.category;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.Locale;
import org.hibernate.validator.constraints.CodePointLength;

record CreateCategoryRequest(
        @NotBlank @Pattern(regexp = "[A-Z0-9_-]{1,30}") String code,
        @NotBlank @CodePointLength(max = 100) String name,
        @CodePointLength(max = 500) String description
) {
    CreateCategoryRequest {
        code = CategoryText.trim(code);
        if (code != null && code.matches("[A-Za-z0-9_-]+")) {
            code = code.toUpperCase(Locale.ROOT);
        }
        name = CategoryText.trim(name);
        description = CategoryText.optional(description);
    }

    @JsonAnySetter
    public void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported category field");
    }
}
