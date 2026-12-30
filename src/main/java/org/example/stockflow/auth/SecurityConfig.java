package org.example.stockflow.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
class SecurityConfig {
    private static final String STAFF_ACCOUNTS = "/api/v1/admin/staff-accounts";

    @Bean
    AuthenticationManager authenticationManager(StockFlowUserDetailsService details, PasswordEncoder encoder) {
        var provider = new DaoAuthenticationProvider(details);
        provider.setPasswordEncoder(encoder);
        // Check the password before revealing an inactive account.
        provider.setPreAuthenticationChecks(user -> {});
        provider.setPostAuthenticationChecks(user -> {
            if (user instanceof StockFlowUserDetailsService.LoginPrincipal principal && !principal.isEnabled()) {
                throw new StockFlowUserDetailsService.InactiveAccount(principal.status());
            }
        });
        return new ProviderManager(provider);
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtService tokens,
            StockFlowUserDetailsService details, ObjectMapper json) throws Exception {
        AuthenticationEntryPoint unauthorized = (request, response, failure) -> {
            response.setHeader("WWW-Authenticate", "Bearer");
            writeError(response, json, 401, "UNAUTHENTICATED", "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
        };
        return http
                .cors(Customizer.withDefaults())
                // Bearer tokens are sent explicitly in Authorization, with no authentication cookie.
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/v1/health").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/auth/me").hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.GET, "/api/v1/suppliers", "/api/v1/suppliers/statistics",
                                "/api/v1/suppliers/{id}").hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.POST, "/api/v1/suppliers").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/suppliers/{id}").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/suppliers/{id}/status").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/logout", "/api/v1/auth/change-password").hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.GET, "/api/v1/users/me").hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.GET, "/api/v1/categories", "/api/v1/categories/statistics")
                        .hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.GET, "/api/v1/products/code-exists").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/products", "/api/v1/products/statistics",
                                "/api/v1/products/filter-options/categories",
                                "/api/v1/products/{id}").hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.POST, "/api/v1/products").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/products/{id}").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/products/{id}/status").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/categories").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/categories/{id}").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/categories/{id}/status").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/users/me").hasAnyRole("ADMIN", "STAFF")
                        .requestMatchers(HttpMethod.GET, STAFF_ACCOUNTS, STAFF_ACCOUNTS + "/statistics", STAFF_ACCOUNTS + "/{id}").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, STAFF_ACCOUNTS).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, STAFF_ACCOUNTS + "/{id}").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PATCH, STAFF_ACCOUNTS + "/{id}/approve", STAFF_ACCOUNTS + "/{id}/reject",
                                STAFF_ACCOUNTS + "/{id}/lock", STAFF_ACCOUNTS + "/{id}/unlock").hasRole("ADMIN")
                        .anyRequest().denyAll())
                .oauth2ResourceServer(oauth -> oauth.authenticationEntryPoint(unauthorized)
                        .jwt(jwt -> jwt.decoder(tokens.decoder()).jwtAuthenticationConverter(details::authenticateToken)))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(unauthorized)
                        .accessDeniedHandler((request, response, failure) ->
                                writeError(response, json, 403, "FORBIDDEN", "Bạn không có quyền truy cập.")))
                .build();
    }

    private static void writeError(HttpServletResponse response, ObjectMapper json,
                                   int status, String code, String message) throws IOException {
        response.setStatus(status);
        response.setHeader("Cache-Control", "no-store");
        response.setContentType("application/json;charset=UTF-8");
        json.writeValue(response.getOutputStream(), Map.of("code", code, "message", message));
    }
}
