package org.example.stockflow.product;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import org.example.stockflow.category.Category;
import org.hibernate.annotations.DynamicUpdate;

@Entity
@DynamicUpdate
@Table(name = "products")
class Product {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30, updatable = false)
    private String code;

    @Column(nullable = false, length = 150)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(nullable = false, length = 30)
    private String unit;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal purchasePrice;

    @Column(nullable = false, precision = 15, scale = 2)
    private BigDecimal sellingPrice;

    @Column(name = "minimum_stock", nullable = false)
    private int minimumStock;

    @Column(length = 500)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ProductStatus status;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    protected Product() {}

    Product(CreateProductRequest request, Category category, LocalDateTime now) {
        this.code = request.code();
        this.name = request.name();
        this.category = category;
        this.unit = request.unit();
        this.purchasePrice = request.purchasePrice().setScale(2);
        this.sellingPrice = request.sellingPrice().setScale(2);
        this.minimumStock = request.minimumStock() == null ? 0 : request.minimumStock();
        this.description = request.description();
        this.status = ProductStatus.ACTIVE;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void updateDetails(UpdateProductRequest request, Category category, int minimumStock, LocalDateTime now) {
        this.name = request.name();
        this.category = category;
        this.unit = request.unit();
        this.purchasePrice = request.purchasePrice().setScale(2);
        this.sellingPrice = request.sellingPrice().setScale(2);
        this.description = request.description();
        this.minimumStock = minimumStock;
        this.updatedAt = now;
    }

    void changeStatus(ProductStatus target, LocalDateTime now) {
        this.status = target;
        this.updatedAt = now;
    }

    Long getId() { return id; }
    String getCode() { return code; }
    String getName() { return name; }
    Category getCategory() { return category; }
    String getUnit() { return unit; }
    BigDecimal getPurchasePrice() { return purchasePrice; }
    BigDecimal getSellingPrice() { return sellingPrice; }
    int getMinimumStock() { return minimumStock; }
    String getDescription() { return description; }
    ProductStatus getStatus() { return status; }
    LocalDateTime getCreatedAt() { return createdAt; }
    LocalDateTime getUpdatedAt() { return updatedAt; }
}
