package org.example.stockflow.category;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;

record UpdateCategoryStatusRequest(JsonNode status) {
    UpdateCategoryStatusRequest {
        if (status == null || !status.isTextual()
                || !("ACTIVE".equals(status.textValue()) || "INACTIVE".equals(status.textValue()))) {
            throw new IllegalArgumentException("Invalid category status");
        }
    }

    CategoryStatus targetStatus() {
        return CategoryStatus.valueOf(status.textValue());
    }

    @JsonAnySetter
    public void rejectUnknownField(String name, Object value) {
        throw new IllegalArgumentException("Unsupported category field");
    }
}
