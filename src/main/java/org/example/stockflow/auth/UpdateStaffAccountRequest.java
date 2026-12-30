package org.example.stockflow.auth;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

record UpdateStaffAccountRequest(
        @JsonDeserialize(using = CreateStaffAccountRequest.Text.class) @NotBlank @Size(min = 2, max = 100) String fullName,
        @JsonDeserialize(using = CreateStaffAccountRequest.Text.class) @Pattern(regexp = "(?:0|\\+84)[1-9][0-9]{8}") String phone,
        @JsonDeserialize(using = CreateStaffAccountRequest.Text.class) @Size(max = 255) String address
) {
    UpdateStaffAccountRequest {
        fullName = fullName == null ? null : fullName.strip();
        phone = optional(phone == null ? null : phone.replaceAll("(?U)\\s+", ""));
        address = optional(address);
    }

    private static String optional(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported staff profile field");
    }
}
