package org.example.stockflow.category;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "categories")
public class Category {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30, updatable = false)
    private String code;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 500)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CategoryStatus status;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    protected Category() {}

    Category(String code, String name, String description, LocalDateTime now) {
        this.code = code;
        this.name = name;
        this.description = description;
        this.status = CategoryStatus.ACTIVE;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void updateDetails(String name, String description, LocalDateTime now) {
        this.name = name;
        this.description = description;
        this.updatedAt = now;
    }

    void changeStatus(CategoryStatus targetStatus, LocalDateTime now) {
        this.status = targetStatus;
        this.updatedAt = now;
    }

    public Long getId() { return id; }
    String getCode() { return code; }
    public String getName() { return name; }
    String getDescription() { return description; }
    public CategoryStatus getStatus() { return status; }
    LocalDateTime getCreatedAt() { return createdAt; }
    LocalDateTime getUpdatedAt() { return updatedAt; }
}
