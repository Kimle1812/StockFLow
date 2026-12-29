package org.example.stockflow.product;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.Locale;
import org.hibernate.validator.constraints.CodePointLength;

record CreateProductRequest(
        @JsonDeserialize(using = Text.class) @NotBlank @Pattern(regexp = "[A-Z0-9_-]{1,30}") String code,
        @JsonDeserialize(using = Text.class) @NotBlank @CodePointLength(max = 150) String name,
        @JsonDeserialize(using = Id.class) @NotNull @Positive Long categoryId,
        @JsonDeserialize(using = Text.class) @NotBlank @CodePointLength(max = 30) String unit,
        @JsonDeserialize(using = Price.class) @NotNull @DecimalMin("0") @Digits(integer = 13, fraction = 2) BigDecimal purchasePrice,
        @JsonDeserialize(using = Price.class) @NotNull @DecimalMin("0") @Digits(integer = 13, fraction = 2) BigDecimal sellingPrice,
        @JsonDeserialize(using = Text.class) @CodePointLength(max = 500) String description,
        @JsonDeserialize(using = MinimumStockDeserializer.class) @PositiveOrZero Integer minimumStock
) {
    CreateProductRequest {
        code = trim(code);
        if (code != null && code.matches("[A-Za-z0-9_-]+")) code = code.toUpperCase(Locale.ROOT);
        name = trim(name);
        unit = trim(unit);
        description = normalizeDescription(description);
    }

    static String trim(String text) {
        return text == null ? null : text.replaceAll("^[\\s\\p{Z}\\uFEFF]+|[\\s\\p{Z}\\uFEFF]+$", "");
    }

    static String normalizeDescription(String text) {
        String trimmed = trim(text);
        return "".equals(trimmed) ? null : trimmed;
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported product field");
    }

    static final class Text extends JsonDeserializer<String> {
        @Override
        public String deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (parser.hasToken(JsonToken.VALUE_STRING)) return parser.getText();
            return context.reportInputMismatch(String.class, "Expected a JSON string");
        }
    }

    static final class Id extends JsonDeserializer<Long> {
        @Override
        public Long deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (parser.hasToken(JsonToken.VALUE_NUMBER_INT)) return parser.getLongValue();
            return context.reportInputMismatch(Long.class, "Expected an integer ID");
        }
    }

    static final class Price extends JsonDeserializer<BigDecimal> {
        @Override
        public BigDecimal deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if ((parser.currentToken().isNumeric() || parser.hasToken(JsonToken.VALUE_STRING))
                    && parser.getText().matches("-?[0-9]+(?:\\.[0-9]+)?")) {
                return new BigDecimal(parser.getText());
            }
            return context.reportInputMismatch(BigDecimal.class, "Expected a decimal price");
        }
    }
}
