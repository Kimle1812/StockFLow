package org.example.stockflow.category;

import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface CategoryRepository extends JpaRepository<Category, Long> {
    @Query("""
            select category from Category category
            where (:status is null or category.status = :status)
              and (:pattern is null or (category.code like :pattern escape '!'
                                      or category.name like :pattern escape '!'))
            """)
    Page<Category> search(CategoryStatus status, String pattern, Pageable pageable);

    long countByStatus(CategoryStatus status);
    boolean existsByCode(String code);
    boolean existsByName(String name);
    boolean existsByNameAndIdNot(String name, long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select category from Category category where category.id = :id")
    Optional<Category> lockById(long id);
}
