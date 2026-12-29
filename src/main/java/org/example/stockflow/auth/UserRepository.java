package org.example.stockflow.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import java.util.Optional;
import java.time.LocalDateTime;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface UserRepository extends JpaRepository<User, Long> {
    boolean existsByEmail(String email);
    boolean existsByRoleName(Role.Name role);

    @Modifying
    @Query("""
            update User u set u.tokenVersion = u.tokenVersion + 1
            where u.id = :id and u.tokenVersion = :expectedVersion and u.status = :status
            """)
    int advanceTokenVersion(Long id, long expectedVersion, User.Status status);

    @Modifying
    @Query("""
            update User u set u.passwordHash = :hash, u.tokenVersion = u.tokenVersion + 1, u.updatedAt = :now
            where u.id = :id and u.tokenVersion = :expectedVersion and u.status = :status
            """)
    int changePassword(Long id, long expectedVersion, User.Status status, String hash, LocalDateTime now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id and u.role.name = :role")
    Optional<User> lockByIdAndRole(Long id, Role.Name role);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> lockById(Long id);

    @Query("""
            select u from User u where u.role.name = :role
            and (:status is null or u.status = :status)
            and (locate(:search, lower(u.fullName)) > 0 or locate(:search, lower(u.email)) > 0)
            """)
    Page<User> searchAccounts(Role.Name role, User.Status status, String search, Pageable pageable);
    @EntityGraph(attributePaths = "role")
    Optional<User> findByEmail(String email);

    @Override
    @EntityGraph(attributePaths = "role")
    Optional<User> findById(Long id);
}
