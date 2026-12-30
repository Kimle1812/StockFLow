package org.example.stockflow.supplier;

import jakarta.validation.Valid;
import org.example.stockflow.auth.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.util.MultiValueMap;

@RestController
@RequestMapping("/api/v1/suppliers")
public class SupplierController {
    private final SupplierService suppliers;

    SupplierController(SupplierService suppliers) {
        this.suppliers = suppliers;
    }

    @GetMapping
    SupplierPageResponse list(@AuthenticationPrincipal AuthenticatedUser user, @RequestParam MultiValueMap<String, String> params) {
        return suppliers.list(user, params);
    }

    @GetMapping("/statistics")
    SupplierStatisticsResponse statistics(@AuthenticationPrincipal AuthenticatedUser user) {
        return suppliers.statistics(user);
    }

    @GetMapping("/{id}")
    ResponseEntity<SupplierResponse> detail(@PathVariable String id, @AuthenticationPrincipal AuthenticatedUser user) {
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(suppliers.getById(id, user));
    }

    @PostMapping
    ResponseEntity<SupplierResponse> create(@AuthenticationPrincipal AuthenticatedUser user,
                                            @Valid @RequestBody CreateSupplierRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(suppliers.create(user, request));
    }

    @PutMapping("/{id}")
    SupplierResponse update(@PathVariable String id, @AuthenticationPrincipal AuthenticatedUser user,
                            @Valid @RequestBody UpdateSupplierRequest request) {
        return suppliers.update(id, user, request);
    }

    @PatchMapping("/{id}/status")
    SupplierResponse updateStatus(@PathVariable String id, @AuthenticationPrincipal AuthenticatedUser user,
                                  @Valid @RequestBody UpdateSupplierStatusRequest request) {
        return suppliers.updateStatus(id, user, request.targetStatus());
    }
}
