package org.example.stockflow.category;

import java.util.List;
import org.springframework.data.domain.Page;

record CategoryPageResponse(List<CategoryResponse> content, int page, int size,
                            long totalElements, int totalPages, boolean first, boolean last) {
    static CategoryPageResponse from(Page<Category> result) {
        return new CategoryPageResponse(result.map(CategoryResponse::from).getContent(),
                result.getNumber(), result.getSize(), result.getTotalElements(),
                result.getTotalPages(), result.isFirst(), result.isLast());
    }
}
