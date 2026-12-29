package org.example.stockflow.product;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
record ProductStatistics(long total, long active, Long inactive) {}
