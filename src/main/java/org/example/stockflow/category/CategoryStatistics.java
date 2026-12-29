package org.example.stockflow.category;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
record CategoryStatistics(long total, long active, Long inactive) {}
