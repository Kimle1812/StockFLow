package org.example.stockflow.supplier;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.io.IOException;
import java.util.Locale;
import org.hibernate.validator.constraints.CodePointLength;

record CreateSupplierRequest(
        @JsonDeserialize(using = Text.class) @NotBlank @Pattern(regexp = "[A-Z0-9_-]{1,30}") String code,
        @JsonDeserialize(using = Text.class) @NotBlank @CodePointLength(max = 150) String name,
        @JsonDeserialize(using = Text.class) @CodePointLength(max = 100) String contactName,
        @JsonDeserialize(using = Text.class) @CodePointLength(max = 20)
        @Pattern(regexp = CreateSupplierRequest.PHONE_PATTERN) String phone,
        @JsonDeserialize(using = Text.class) @Email @CodePointLength(max = 254) String email,
        @JsonDeserialize(using = Text.class) @CodePointLength(max = 255) String address,
        @JsonDeserialize(using = Text.class) @Pattern(regexp = CreateSupplierRequest.TAX_CODE_PATTERN) String taxCode,
        @JsonDeserialize(using = Text.class) @CodePointLength(max = 500) String description
) {
    static final String PHONE_PATTERN = "(?=(?:[^0-9]*[0-9]){7,15}[^0-9]*$)\\+?[0-9(). -]+";
    static final String TAX_CODE_PATTERN = "[0-9]{10}(?:-?[0-9]{3})?";

    CreateSupplierRequest {
        code = normalize(code);
        if (code != null && code.matches("[A-Za-z0-9_-]+")) code = code.toUpperCase(Locale.ROOT);
        name = normalize(name);
        contactName = normalize(contactName);
        phone = normalize(phone);
        email = normalize(email);
        address = normalize(address);
        taxCode = normalize(taxCode);
        description = normalize(description);
    }

    static String normalize(String value) {
        if (value == null) return null;
        String trimmed = value.replaceAll("^[\\s\\p{Z}\\uFEFF]+|[\\s\\p{Z}\\uFEFF]+$", "");
        return trimmed.isEmpty() ? null : trimmed;
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported supplier field");
    }

    static final class Text extends JsonDeserializer<String> {
        @Override
        public String deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (parser.hasToken(JsonToken.VALUE_STRING) && parser.getTextLength() <= 4096) return parser.getText();
            return context.reportInputMismatch(String.class, "Expected a JSON string within the input limit");
        }
    }
}
