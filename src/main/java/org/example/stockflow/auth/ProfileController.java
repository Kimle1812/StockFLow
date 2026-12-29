package org.example.stockflow.auth;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users/me")
class ProfileController {
    private final ProfileService profiles;

    ProfileController(ProfileService profiles) {
        this.profiles = profiles;
    }

    @GetMapping
    ProfileService.Profile read(@AuthenticationPrincipal AuthenticatedUser user) {
        return profiles.read(user);
    }

    @PutMapping
    ProfileService.Profile update(@AuthenticationPrincipal AuthenticatedUser user, @Valid @RequestBody Update request) {
        return profiles.update(user, request);
    }

    record Update(
            @NotBlank @Size(min = 2, max = 100) String fullName,
            @Pattern(regexp = "(?:0|\\+84)[1-9][0-9]{8}") String phone,
            @Size(max = 255) String address
    ) {
        Update {
            fullName = fullName == null ? null : fullName.strip();
            phone = optional(phone == null ? null : phone.replaceAll("(?U)\\s+", ""));
            address = optional(address);
        }

        private static String optional(String value) {
            return value == null || value.isBlank() ? null : value.strip();
        }

        @JsonAnySetter
        public void rejectUnknownField(String name, Object value) {
            throw new IllegalArgumentException("Unsupported profile field");
        }
    }
}
