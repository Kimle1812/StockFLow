package org.example.stockflow.supplier;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

record UpdateSupplierStatusRequest(
        @JsonDeserialize(using = CreateSupplierRequest.Text.class)
        @NotNull @Pattern(regexp = "ACTIVE|INACTIVE") String status
) {
    SupplierStatus targetStatus() {
        return SupplierStatus.valueOf(status);
    }

    @JsonAnySetter
    void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported supplier status field");
    }
}
