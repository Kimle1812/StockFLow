package org.example.stockflow.supplier;

import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface SupplierRepository extends JpaRepository<Supplier, Long> {
    boolean existsByCode(String code);

    Optional<Supplier> findByIdAndStatus(Long id, SupplierStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Supplier s where s.id = :id")
    Optional<Supplier> findByIdForUpdate(@Param("id") long id);

    @Query("""
            select s from Supplier s
            where (:status is null or s.status = :status)
              and (:pattern is null or (s.code like :pattern escape '!' or s.name like :pattern escape '!'
                   or s.phone like :pattern escape '!' or s.email like :pattern escape '!'))
            """)
    Page<Supplier> search(@Param("status") SupplierStatus status, @Param("pattern") String pattern, Pageable page);

    long countByStatus(SupplierStatus status);

    @Query("""
            select count(s) as total, count(case when s.status = :active then 1 else null end) as active
            from Supplier s
            """)
    Counts countAllStatuses(@Param("active") SupplierStatus active);

    interface Counts {
        long getTotal();
        long getActive();
    }
}
