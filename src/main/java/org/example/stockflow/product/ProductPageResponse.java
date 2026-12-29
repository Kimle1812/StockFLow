package org.example.stockflow.product;

import java.util.List;
import org.springframework.data.domain.Page;

record ProductPageResponse(List<ProductResponse> content, int page, int size, long totalElements,
                           int totalPages, boolean first, boolean last) {
    static ProductPageResponse from(Page<ProductResponse> result) {
        return new ProductPageResponse(result.getContent(), result.getNumber(), result.getSize(),
                result.getTotalElements(), result.getTotalPages(), result.isFirst(), result.isLast());
    }
}
