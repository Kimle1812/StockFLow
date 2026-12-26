package org.example.stockflow.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByName(Role.Name name);
}
