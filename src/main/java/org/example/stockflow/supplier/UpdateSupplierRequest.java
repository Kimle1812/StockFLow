package org.example.stockflow.supplier;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.hibernate.validator.constraints.CodePointLength;

record UpdateSupplierRequest(
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @NotBlank @CodePointLength(max = 150) String name,
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @CodePointLength(max = 100) String contactName,
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @CodePointLength(max = 20)
        @Pattern(regexp = CreateSupplierRequest.PHONE_PATTERN) String phone,
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @Email @CodePointLength(max = 254) String email,
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @CodePointLength(max = 255) String address,
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @Pattern(regexp = CreateSupplierRequest.TAX_CODE_PATTERN) String taxCode,
        @JsonDeserialize(using = CreateSupplierRequest.Text.class) @CodePointLength(max = 500) String description
) {
    UpdateSupplierRequest {
        name = CreateSupplierRequest.normalize(name);
        contactName = CreateSupplierRequest.normalize(contactName);
        phone = CreateSupplierRequest.normalize(phone);
        email = CreateSupplierRequest.normalize(email);
        address = CreateSupplierRequest.normalize(address);
        taxCode = CreateSupplierRequest.normalize(taxCode);
        description = CreateSupplierRequest.normalize(description);
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported supplier update field");
    }
}
