package org.example.stockflow.auth;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ProfileService {
    record Profile(Long id, String fullName, String email, String phone, String address,
                   String role, User.Status status, LocalDateTime createdAt, LocalDateTime updatedAt) {
        static Profile from(User user) {
            return new Profile(user.getId(), user.getFullName(), user.getEmail(), user.getPhone(), user.getAddress(),
                    user.getRole().getName().name(), user.getStatus(), user.getCreatedAt(), user.getUpdatedAt());
        }
    }

    private final UserRepository users;

    ProfileService(UserRepository users) {
        this.users = users;
    }

    @Transactional(readOnly = true)
    public Profile read(AuthenticatedUser principal) {
        return Profile.from(requireCurrent(users.findById(principal.id()), principal));
    }

    @Transactional
    public Profile update(AuthenticatedUser principal, ProfileController.Update request) {
        var user = requireCurrent(users.lockById(principal.id()), principal);
        user.updateProfile(request.fullName(), request.phone(), request.address(),
                LocalDateTime.now(Clock.systemUTC()).truncatedTo(ChronoUnit.MICROS));
        return Profile.from(user);
    }

    private static User requireCurrent(Optional<User> user, AuthenticatedUser principal) {
        return user.filter(candidate -> candidate.isActive() && candidate.getTokenVersion() == principal.tokenVersion())
                .orElseThrow(() -> new RegistrationException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED",
                        "Phiên đăng nhập không hợp lệ hoặc đã hết hạn."));
    }
}
