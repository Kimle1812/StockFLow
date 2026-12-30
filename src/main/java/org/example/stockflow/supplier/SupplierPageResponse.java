package org.example.stockflow.supplier;

import java.util.List;
import org.springframework.data.domain.Page;

record SupplierPageResponse(List<SupplierResponse> content, int page, int size, long totalElements,
                            int totalPages, boolean first, boolean last) {
    static SupplierPageResponse from(Page<Supplier> result) {
        return new SupplierPageResponse(result.map(Supplier::toResponse).getContent(), result.getNumber(),
                result.getSize(), result.getTotalElements(), result.getTotalPages(), result.isFirst(), result.isLast());
    }
}
