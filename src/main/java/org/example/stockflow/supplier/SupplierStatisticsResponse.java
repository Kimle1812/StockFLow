package org.example.stockflow.supplier;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
record SupplierStatisticsResponse(long total, long active, Long inactive) {}
