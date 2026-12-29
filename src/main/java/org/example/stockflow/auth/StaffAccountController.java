package org.example.stockflow.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/staff-accounts")
class StaffAccountController {
    private final StaffAccounts accounts;

    StaffAccountController(StaffAccounts accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    StaffAccounts.AccountPage list(@RequestParam(defaultValue = "") String status,
                                    @RequestParam(defaultValue = "") String search,
                                    @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "10") int size) {
        return accounts.list(status, search, page, size);
    }

    @GetMapping("/{id}")
    StaffAccounts.Account detail(@PathVariable Long id) {
        return accounts.detail(id);
    }

    @PatchMapping("/{id}/approve")
    StaffAccounts.Account approve(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser admin) {
        return accounts.transition(id, admin.id(), StaffAccounts.Action.APPROVE, null);
    }

    @PatchMapping("/{id}/reject")
    StaffAccounts.Account reject(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser admin,
                                 @Valid @RequestBody Rejection request) {
        return accounts.transition(id, admin.id(), StaffAccounts.Action.REJECT, request.reason());
    }

    @PatchMapping("/{id}/lock")
    StaffAccounts.Account lock(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser admin) {
        return accounts.transition(id, admin.id(), StaffAccounts.Action.LOCK, null);
    }

    @PatchMapping("/{id}/unlock")
    StaffAccounts.Account unlock(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser admin) {
        return accounts.transition(id, admin.id(), StaffAccounts.Action.UNLOCK, null);
    }

    record Rejection(@NotBlank @Size(max = 500) String reason) {}
}
