package org.example.stockflow.auth;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.Objects;

@Entity
@Table(name = "users")
class User {
    enum Status { PENDING, ACTIVE, REJECTED, LOCKED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String fullName;
    @Column(length = 20)
    private String phone;
    @Column(length = 255)
    private String address;
    private String email;
    private String passwordHash;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id", nullable = false)
    private Role role;
    @Enumerated(EnumType.STRING)
    private Status status;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private Long approvedBy;
    private LocalDateTime approvedAt;
    private LocalDateTime rejectedAt;
    private String rejectionReason;
    private long tokenVersion;

    protected User() {}

    User(String fullName, String email, String passwordHash, Role role, Status status, LocalDateTime now) {
        this.fullName = fullName;
        this.email = email;
        this.passwordHash = passwordHash;
        this.role = role;
        this.status = status;
        this.createdAt = now;
        this.updatedAt = now;
    }

    void approve(Long admin, LocalDateTime now) {
        status = Status.ACTIVE;
        approvedBy = admin;
        approvedAt = now;
        updatedAt = now;
    }

    void reject(String reason, LocalDateTime now) {
        status = Status.REJECTED;
        rejectionReason = reason;
        rejectedAt = now;
        updatedAt = now;
    }

    void lock(LocalDateTime now) {
        status = Status.LOCKED;
        tokenVersion++;
        updatedAt = now;
    }

    void unlock(LocalDateTime now) {
        status = Status.ACTIVE;
        updatedAt = now;
    }

    void updateProfile(String name, String phone, String address, LocalDateTime now) {
        if (fullName.equals(name) && Objects.equals(this.phone, phone) && Objects.equals(this.address, address)) return;
        fullName = name;
        this.phone = phone;
        this.address = address;
        updatedAt = now;
    }

    Long getId() { return id; }
    String getEmail() { return email; }
    String getFullName() { return fullName; }
    String getPhone() { return phone; }
    String getAddress() { return address; }
    LocalDateTime getUpdatedAt() { return updatedAt; }
    String getPasswordHash() { return passwordHash; }
    Role getRole() { return role; }
    Status getStatus() { return status; }
    LocalDateTime getCreatedAt() { return createdAt; }
    Long getApprovedBy() { return approvedBy; }
    LocalDateTime getApprovedAt() { return approvedAt; }
    LocalDateTime getRejectedAt() { return rejectedAt; }
    String getRejectionReason() { return rejectionReason; }
    long getTokenVersion() { return tokenVersion; }
    boolean isActive() { return status == Status.ACTIVE; }
}
