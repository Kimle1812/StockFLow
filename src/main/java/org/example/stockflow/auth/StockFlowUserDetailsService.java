package org.example.stockflow.auth;

import java.util.Collection;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.resource.BearerTokenErrors;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

@Service
class StockFlowUserDetailsService implements UserDetailsService {
    private final UserRepository users;

    StockFlowUserDetailsService(UserRepository users) {
        this.users = users;
    }

    @Override
    public UserDetails loadUserByUsername(String email) {
        return users.findByEmail(email).map(LoginPrincipal::new)
                .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));
    }

    UsernamePasswordAuthenticationToken authenticateToken(Jwt jwt) {
        User user;
        try {
            user = users.findById(Long.valueOf(jwt.getSubject())).filter(User::isActive).orElse(null);
        } catch (NumberFormatException ignored) {
            user = null;
        }
        Object tokenVersion = jwt.getClaims().get("ver");
        if (user == null || (!(tokenVersion instanceof Long) && !(tokenVersion instanceof Integer))
                || ((Number) tokenVersion).longValue() != user.getTokenVersion()) {
            throw new OAuth2AuthenticationException(BearerTokenErrors.invalidToken("Invalid session"));
        }
        var principal = AuthenticatedUser.from(user);
        return UsernamePasswordAuthenticationToken.authenticated(principal, null, authorities(principal));
    }

    private static List<GrantedAuthority> authorities(AuthenticatedUser user) {
        return List.of(new SimpleGrantedAuthority("ROLE_" + user.role()));
    }

    static final class LoginPrincipal implements UserDetails, org.springframework.security.core.CredentialsContainer {
        private final AuthenticatedUser user;
        private final User.Status status;
        private String passwordHash;

        LoginPrincipal(User source) {
            this.user = AuthenticatedUser.from(source);
            this.status = source.getStatus();
            this.passwordHash = source.getPasswordHash();
        }

        AuthenticatedUser user() { return user; }
        User.Status status() { return status; }
        long tokenVersion() { return user.tokenVersion(); }
        @Override public String getUsername() { return user.email(); }
        @Override public String getPassword() { return passwordHash; }
        @Override public boolean isEnabled() { return status == User.Status.ACTIVE; }
        @Override public Collection<? extends GrantedAuthority> getAuthorities() { return authorities(user); }
        @Override public void eraseCredentials() { passwordHash = null; }
    }

    static final class InactiveAccount extends org.springframework.security.authentication.DisabledException {
        final User.Status status;

        InactiveAccount(User.Status status) {
            super("Inactive account");
            this.status = status;
        }
    }
}
