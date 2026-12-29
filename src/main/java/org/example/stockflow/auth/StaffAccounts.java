package org.example.stockflow.auth;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class StaffAccounts {
    enum Action {
        APPROVE(User.Status.PENDING), REJECT(User.Status.PENDING), LOCK(User.Status.ACTIVE), UNLOCK(User.Status.LOCKED);

        final User.Status required;
        Action(User.Status required) { this.required = required; }
    }

    record Account(Long id, String fullName, String email, String status, LocalDateTime createdAt,
                   Long approvedBy, LocalDateTime approvedAt, LocalDateTime rejectedAt, String rejectionReason) {
        static Account from(User user) {
            return new Account(user.getId(), user.getFullName(), user.getEmail(), user.getStatus().name(),
                    user.getCreatedAt(), user.getApprovedBy(), user.getApprovedAt(),
                    user.getRejectedAt(), user.getRejectionReason());
        }
    }
    record AccountPage(List<Account> items, long total, int page, int size) {}

    private final UserRepository users;

    StaffAccounts(UserRepository users) {
        this.users = users;
    }

    @Transactional(readOnly = true)
    public AccountPage list(String status, String search, int page, int size) {
        if (page < 0 || size < 1 || size > 100 || search.length() > 254) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "INVALID_FILTER", "Bộ lọc không hợp lệ.");
        }
        User.Status filter;
        try {
            filter = status.isBlank() ? null : User.Status.valueOf(status);
        } catch (IllegalArgumentException ex) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "INVALID_FILTER", "Trạng thái lọc không hợp lệ.");
        }
        var results = users.searchAccounts(Role.Name.STAFF, filter, search.strip().toLowerCase(Locale.ROOT),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id")));
        return new AccountPage(results.map(Account::from).getContent(), results.getTotalElements(), page, size);
    }

    @Transactional
    public Account transition(Long id, Long admin, Action action, String reason) {
        User user = users.lockByIdAndRole(id, Role.Name.STAFF).orElseThrow(() ->
                new RegistrationException(HttpStatus.NOT_FOUND, "STAFF_NOT_FOUND", "Không tìm thấy tài khoản nhân viên."));
        if (user.getStatus() != action.required) {
            throw new RegistrationException(HttpStatus.CONFLICT, "INVALID_TRANSITION", "Trạng thái hiện tại không cho phép thao tác.");
        }
        var now = LocalDateTime.now(Clock.systemUTC());
        switch (action) {
            case APPROVE -> user.approve(admin, now);
            case REJECT -> user.reject(reason.strip(), now);
            case LOCK -> user.lock(now);
            case UNLOCK -> user.unlock(now);
        }
        return Account.from(user);
    }

    @Transactional(readOnly = true)
    public Account detail(Long id) {
        return users.findById(id).filter(user -> user.getRole().getName() == Role.Name.STAFF)
                .map(Account::from)
                .orElseThrow(() -> new RegistrationException(HttpStatus.NOT_FOUND, "STAFF_NOT_FOUND",
                        "Không tìm thấy tài khoản nhân viên."));
    }
}
