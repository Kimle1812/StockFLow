package org.example.stockflow.category;

import java.time.LocalDateTime;

public record CategoryResponse(Long id, String code, String name, String description, CategoryStatus status,
                               LocalDateTime createdAt, LocalDateTime updatedAt) {
    static CategoryResponse from(Category category) {
        return new CategoryResponse(category.getId(), category.getCode(), category.getName(), category.getDescription(),
                category.getStatus(), category.getCreatedAt(), category.getUpdatedAt());
    }
}
