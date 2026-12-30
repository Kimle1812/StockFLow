package org.example.stockflow.supplier;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.Objects;

@Entity
@Table(name = "suppliers")
class Supplier {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30, updatable = false)
    private String code;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 100)
    private String contactName;

    @Column(length = 20)
    private String phone;

    @Column(length = 254)
    private String email;

    @Column(length = 255)
    private String address;

    @Column(length = 20)
    private String taxCode;

    @Column(length = 500)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SupplierStatus status;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    protected Supplier() {}

    Supplier(CreateSupplierRequest request, LocalDateTime now) {
        code = request.code();
        name = request.name();
        contactName = request.contactName();
        phone = request.phone();
        email = request.email();
        address = request.address();
        taxCode = request.taxCode();
        description = request.description();
        status = SupplierStatus.ACTIVE;
        createdAt = now;
        updatedAt = now;
    }

    SupplierResponse toResponse() {
        return new SupplierResponse(id, code, name, contactName, phone, email, address, taxCode,
                description, status, createdAt, updatedAt);
    }

    void updateDetails(UpdateSupplierRequest request, LocalDateTime now) {
        if (Objects.equals(name, request.name()) && Objects.equals(contactName, request.contactName())
                && Objects.equals(phone, request.phone()) && Objects.equals(email, request.email())
                && Objects.equals(address, request.address()) && Objects.equals(taxCode, request.taxCode())
                && Objects.equals(description, request.description())) return;

        name = request.name();
        contactName = request.contactName();
        phone = request.phone();
        email = request.email();
        address = request.address();
        taxCode = request.taxCode();
        description = request.description();
        markUpdated(now);
    }

    void changeStatus(SupplierStatus target, LocalDateTime now) {
        if (status == target) return;
        status = target;
        markUpdated(now);
    }

    private void markUpdated(LocalDateTime now) {
        updatedAt = now.isAfter(updatedAt) ? now : updatedAt.plusNanos(1_000);
    }
}
