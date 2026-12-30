package org.example.stockflow.auth;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.MultiValueMap;

@Service
class StaffAccounts {
    enum Action {
        APPROVE(User.Status.PENDING), REJECT(User.Status.PENDING), LOCK(User.Status.ACTIVE), UNLOCK(User.Status.LOCKED);

        final User.Status required;
        Action(User.Status required) { this.required = required; }
    }

    record Account(Long id, String fullName, String email, String status, LocalDateTime createdAt,
                   Long approvedBy, LocalDateTime approvedAt, LocalDateTime rejectedAt, String rejectionReason,
                   String phone, String address, LocalDateTime updatedAt, String role) {
        static Account from(User user) {
            return new Account(user.getId(), user.getFullName(), user.getEmail(), user.getStatus().name(),
                    user.getCreatedAt(), user.getApprovedBy(), user.getApprovedAt(),
                    user.getRejectedAt(), user.getRejectionReason(), user.getPhone(), user.getAddress(), user.getUpdatedAt(),
                    Role.Name.STAFF.name());
        }
    }
    record AccountPage(List<Account> items, long total, int page, int size,
                       int totalPages, boolean first, boolean last) {}
    record Statistics(long total, long active, long pending, long locked, long rejected) {}

    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder encoder;

    StaffAccounts(UserRepository users, RoleRepository roles, PasswordEncoder encoder) {
        this.users = users;
        this.roles = roles;
        this.encoder = encoder;
    }

    @Transactional
    public Account create(Long adminId, CreateStaffAccountRequest request) {
        if (!request.password().equals(request.confirmPassword())) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Mật khẩu xác nhận không khớp.", "confirmPassword");
        }
        if (PasswordPolicy.exceedsBcryptLimit(request.password())) {
            throw new RegistrationException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR",
                    "Mật khẩu không được vượt quá 72 byte UTF-8.", "password");
        }
        if (users.existsByEmail(request.email())) {
            throw new RegistrationException(HttpStatus.CONFLICT, "DUPLICATE_EMAIL",
                    "Email đã được sử dụng.", "email");
        }
        var role = roles.findByName(Role.Name.STAFF).orElseThrow();
        var now = LocalDateTime.now(Clock.systemUTC());
        var account = new User(request.fullName(), request.email(), encoder.encode(request.password()),
                role, User.Status.PENDING, now);
        account.updateProfile(request.fullName(), request.phone(), request.address(), now);
        account.approve(adminId, now);
        return Account.from(users.saveAndFlush(account));
    }

    @Transactional(readOnly = true)
    public Statistics statistics() {
        var counts = users.countAccounts(Role.Name.STAFF, User.Status.ACTIVE, User.Status.PENDING,
                User.Status.LOCKED, User.Status.REJECTED);
        return new Statistics(counts.getTotal(), counts.getActive(), counts.getPending(),
                counts.getLocked(), counts.getRejected());
    }

    @Transactional(readOnly = true)
    public AccountPage list(MultiValueMap<String, String> params) {
        String keyword = single(params, "keyword");
        String legacySearch = single(params, "search");
        if (keyword != null && legacySearch != null) throw invalidFilter();
        String term = keyword != null ? keyword : legacySearch;
        if (term != null) {
            term = term.strip();
            if (term.codePointCount(0, term.length()) > (keyword != null ? 100 : 254)) throw invalidFilter();
            if (term.isEmpty()) term = null;
        }
        int page = integer(params, "page", 0);
        int size = integer(params, "size", 10);
        if (size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE || params.containsKey("sort")) {
            throw invalidFilter();
        }
        String status = single(params, "status");
        User.Status filter;
        try {
            filter = status == null ? null : User.Status.valueOf(status);
        } catch (IllegalArgumentException ex) {
            throw invalidFilter();
        }
        var results = users.searchAccounts(Role.Name.STAFF, filter, term,
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id")));
        return new AccountPage(results.map(Account::from).getContent(), results.getTotalElements(), page, size,
                results.getTotalPages(), results.isFirst(), results.isLast());
    }

    private static String single(MultiValueMap<String, String> params, String name) {
        var values = params.get(name);
        if (values == null) return null;
        if (values.size() != 1) throw invalidFilter();
        return values.get(0);
    }

    private static int integer(MultiValueMap<String, String> params, String name, int fallback) {
        String value = single(params, name);
        if (value == null) return fallback;
        if (!value.matches("[0-9]+")) throw invalidFilter();
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException overflow) {
            throw invalidFilter();
        }
    }

    private static RegistrationException invalidFilter() {
        return new RegistrationException(HttpStatus.BAD_REQUEST, "INVALID_FILTER",
                "Điều kiện tìm kiếm, trạng thái hoặc phân trang không hợp lệ.");
    }

    @Transactional
    public Account transition(Long id, Long admin, Action action, String reason) {
        User user = requireStaff(users.lockById(id));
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
        return Account.from(requireStaff(users.findById(id)));
    }

    @Transactional
    public Account update(Long id, UpdateStaffAccountRequest request) {
        var user = requireStaff(users.lockById(id));
        user.updateProfile(request.fullName(), request.phone(), request.address(),
                LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS));
        return Account.from(user);
    }

    private static User requireStaff(java.util.Optional<User> candidate) {
        return candidate.filter(user -> user.getRole().getName() == Role.Name.STAFF)
                .orElseThrow(() -> new RegistrationException(HttpStatus.NOT_FOUND, "STAFF_NOT_FOUND",
                        "Không tìm thấy tài khoản nhân viên."));
    }
}
