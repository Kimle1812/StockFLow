package org.example.stockflow.auth;

import jakarta.persistence.*;

@Entity
@Table(name = "roles")
class Role {
    enum Name { ADMIN, STAFF }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Name name;

    protected Role() {}

    Name getName() { return name; }
}
