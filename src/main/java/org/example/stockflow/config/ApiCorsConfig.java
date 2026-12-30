package org.example.stockflow.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration(proxyBeanMethods = false)
class ApiCorsConfig implements WebMvcConfigurer {
    private final String[] origins;

    ApiCorsConfig(@Value("${STOCKFLOW_FRONTEND_ORIGINS:http://localhost:5173,http://127.0.0.1:5173}") String[] origins) {
        this.origins = origins;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/v1/health").allowedOrigins(origins).allowedMethods("GET");
        registry.addMapping("/api/v1/auth/register").allowedOrigins(origins)
                .allowedMethods("POST").allowedHeaders("Content-Type");
        registry.addMapping("/api/v1/auth/login").allowedOrigins(origins)
                .allowedMethods("POST").allowedHeaders("Content-Type");
        registry.addMapping("/api/v1/auth/me").allowedOrigins(origins)
                .allowedMethods("GET").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/categories").allowedOrigins(origins)
                .allowedMethods("GET", "POST").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/categories/statistics").allowedOrigins(origins)
                .allowedMethods("GET").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/products").allowedOrigins(origins)
                .allowedMethods("GET", "POST").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/suppliers").allowedOrigins(origins)
                .allowedMethods("GET", "POST").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/suppliers/statistics").allowedOrigins(origins)
                .allowedMethods("GET").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/suppliers/{id}").allowedOrigins(origins)
                .allowedMethods("GET", "PUT").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/suppliers/{id}/status").allowedOrigins(origins)
                .allowedMethods("PATCH").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/products/statistics").allowedOrigins(origins)
                .allowedMethods("GET").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/products/code-exists").allowedOrigins(origins)
                .allowedMethods("GET").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/products/filter-options/categories").allowedOrigins(origins)
                .allowedMethods("GET").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/products/{id}").allowedOrigins(origins)
                .allowedMethods("GET", "PUT").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/products/{id}/status").allowedOrigins(origins)
                .allowedMethods("PATCH").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/categories/{id}").allowedOrigins(origins)
                .allowedMethods("PUT").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/categories/{id}/status").allowedOrigins(origins)
                .allowedMethods("PATCH").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/auth/logout").allowedOrigins(origins)
                .allowedMethods("POST").allowedHeaders("Authorization");
        registry.addMapping("/api/v1/auth/change-password").allowedOrigins(origins)
                .allowedMethods("POST").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/users/me").allowedOrigins(origins)
                .allowedMethods("GET", "PUT").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/admin/staff-accounts").allowedOrigins(origins)
                .allowedMethods("GET", "POST").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/admin/staff-accounts/{id}").allowedOrigins(origins)
                .allowedMethods("GET", "PUT").allowedHeaders("Authorization", "Content-Type");
        registry.addMapping("/api/v1/admin/staff-accounts/**").allowedOrigins(origins)
                .allowedMethods("GET", "PATCH").allowedHeaders("Authorization", "Content-Type");
    }
}
