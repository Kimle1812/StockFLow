package org.example.stockflow.supplier;

import java.time.LocalDateTime;

public record SupplierResponse(
        Long id,
        String code,
        String name,
        String contactName,
        String phone,
        String email,
        String address,
        String taxCode,
        String description,
        SupplierStatus status,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
