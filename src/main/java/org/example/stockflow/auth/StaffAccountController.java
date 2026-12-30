package org.example.stockflow.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/staff-accounts")
class StaffAccountController {
    private final StaffAccounts accounts;

    StaffAccountController(StaffAccounts accounts) {
        this.accounts = accounts;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    StaffAccounts.Account create(@AuthenticationPrincipal AuthenticatedUser admin,
                                 @Valid @RequestBody CreateStaffAccountRequest request) {
        return accounts.create(admin.id(), request);
    }

    @GetMapping
    StaffAccounts.AccountPage list(@RequestParam MultiValueMap<String, String> params) {
        return accounts.list(params);
    }

    @GetMapping("/statistics")
    StaffAccounts.Statistics statistics() {
        return accounts.statistics();
    }

    @GetMapping("/{id}")
    StaffAccounts.Account detail(@PathVariable String id) {
        return accounts.detail(positiveId(id));
    }

    @PutMapping("/{id}")
    StaffAccounts.Account update(@PathVariable String id, @Valid @RequestBody UpdateStaffAccountRequest request) {
        return accounts.update(positiveId(id), request);
    }

    private static long positiveId(String id) {
        try {
            if (id.matches("[0-9]+")) {
                long parsed = Long.parseLong(id);
                if (parsed > 0) return parsed;
            }
        } catch (NumberFormatException overflow) {
            // An out-of-range ID uses the same response as other invalid path values.
        }
        throw new RegistrationException(HttpStatus.BAD_REQUEST, "INVALID_PARAMETER", "ID nhân viên không hợp lệ.");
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
    StaffAccounts.Account lock(@PathVariable String id, @RequestBody(required = false) byte[] body,
                               @AuthenticationPrincipal AuthenticatedUser admin) {
        return changeAccess(id, body, admin, StaffAccounts.Action.LOCK);
    }

    @PatchMapping("/{id}/unlock")
    StaffAccounts.Account unlock(@PathVariable String id, @RequestBody(required = false) byte[] body,
                                 @AuthenticationPrincipal AuthenticatedUser admin) {
        return changeAccess(id, body, admin, StaffAccounts.Action.UNLOCK);
    }

    private StaffAccounts.Account changeAccess(String id, byte[] body, AuthenticatedUser admin, StaffAccounts.Action action) {
        if (body != null && body.length > 0) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Thao tác khóa và mở khóa không nhận nội dung yêu cầu.");
        }
        return accounts.transition(positiveId(id), admin.id(), action, null);
    }

    record Rejection(@NotBlank @Size(max = 500) String reason) {}
}
