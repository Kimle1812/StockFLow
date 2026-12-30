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
    @Query("select u from User u where u.id = :id")
    Optional<User> lockById(Long id);

    @Query("""
            select u from User u where u.role.name = :role
            and (:status is null or u.status = :status)
            and (:keyword is null or locate(:keyword, u.fullName) > 0
                 or locate(:keyword, u.email) > 0 or locate(:keyword, u.phone) > 0)
            """)
    Page<User> searchAccounts(Role.Name role, User.Status status, String keyword, Pageable pageable);

    @Query("""
            select count(u) as total,
                   count(case when u.status = :active then 1 else null end) as active,
                   count(case when u.status = :pending then 1 else null end) as pending,
                   count(case when u.status = :locked then 1 else null end) as locked,
                   count(case when u.status = :rejected then 1 else null end) as rejected
            from User u where u.role.name = :role
            """)
    AccountCounts countAccounts(Role.Name role, User.Status active, User.Status pending,
                                User.Status locked, User.Status rejected);

    interface AccountCounts {
        long getTotal();
        long getActive();
        long getPending();
        long getLocked();
        long getRejected();
    }

    @EntityGraph(attributePaths = "role")
    Optional<User> findByEmail(String email);

    @Override
    @EntityGraph(attributePaths = "role")
    Optional<User> findById(Long id);
}
