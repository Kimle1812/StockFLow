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
    }
}
