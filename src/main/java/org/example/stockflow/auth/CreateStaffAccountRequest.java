package org.example.stockflow.auth;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.util.Locale;

record CreateStaffAccountRequest(
        @JsonDeserialize(using = Text.class) @NotBlank @Size(min = 2, max = 100) String fullName,
        @JsonDeserialize(using = Text.class) @NotBlank @Email @Size(max = 254) String email,
        @JsonDeserialize(using = Text.class) @Pattern(regexp = "(?:0|\\+84)[1-9][0-9]{8}") String phone,
        @JsonDeserialize(using = Text.class) @Size(max = 255) String address,
        @JsonDeserialize(using = Text.class) @NotBlank @Size(min = PasswordPolicy.MIN_LENGTH, max = PasswordPolicy.MAX_BCRYPT_BYTES) String password,
        @JsonDeserialize(using = Text.class) @NotBlank @Size(max = PasswordPolicy.MAX_BCRYPT_BYTES) String confirmPassword
) {
    CreateStaffAccountRequest {
        fullName = fullName == null ? null : fullName.strip();
        email = email == null ? null : email.strip().toLowerCase(Locale.ROOT);
        phone = optional(phone == null ? null : phone.replaceAll("(?U)\\s+", ""));
        address = optional(address);
    }

    private static String optional(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported staff account field");
    }

    @Override
    public String toString() {
        return "CreateStaffAccountRequest[redacted]";
    }

    static final class Text extends JsonDeserializer<String> {
        @Override
        public String deserialize(JsonParser parser, DeserializationContext context) throws IOException {
            if (!parser.hasToken(JsonToken.VALUE_STRING)) {
                return context.reportInputMismatch(String.class, "Expected a string");
            }
            return parser.getText();
        }
    }
}
