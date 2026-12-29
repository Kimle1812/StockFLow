package org.example.stockflow.product;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface ProductRepository extends JpaRepository<Product, Long> {
    boolean existsByCode(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select product from Product product where product.id = :id")
    Optional<Product> lockById(long id);

    @Query("""
            select product from Product product join fetch product.category
            where product.id = :id and (:status is null or product.status = :status)
            """)
    Optional<Product> findVisibleById(long id, ProductStatus status);

    String VISIBLE_FILTERS = """
            where (:status is null or product.status = :status)
              and (:categoryId is null or product.category.id = :categoryId)
              and (:pattern is null or (product.code like :pattern escape '!' or product.name like :pattern escape '!'))
            """;

    @Query(value = "select product from Product product join fetch product.category " + VISIBLE_FILTERS,
            countQuery = "select count(product) from Product product " + VISIBLE_FILTERS)
    Page<Product> searchByVisibility(ProductStatus status, Long categoryId, String pattern, Pageable pageable);

    @Query("""
            select new org.example.stockflow.product.ProductCategoryOption(category.id, category.name, category.status)
            from Category category order by category.name, category.id
            """)
    List<ProductCategoryOption> adminCategoryOptions();

    @Query("""
            select new org.example.stockflow.product.ProductCategoryOption(category.id, category.name)
            from Category category
            where category.status = org.example.stockflow.category.CategoryStatus.ACTIVE
              or exists (select 1 from Product product where product.category.id = category.id
                         and product.status = org.example.stockflow.product.ProductStatus.ACTIVE)
            order by category.name, category.id
            """)
    List<ProductCategoryOption> staffCategoryOptions();

    long countByStatus(ProductStatus status);
}
