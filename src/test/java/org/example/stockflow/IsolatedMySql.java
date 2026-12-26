package org.example.stockflow;

import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.test.context.support.TestPropertySourceUtils;

public class IsolatedMySql implements ApplicationContextInitializer<ConfigurableApplicationContext> {
    @Override
    public void initialize(ConfigurableApplicationContext context) {
        String url = System.getenv("TEST_DB_URL");
        String user = System.getenv("TEST_DB_USERNAME");
        String password = System.getenv("TEST_DB_PASSWORD");
        if (url == null || !url.matches("jdbc:mysql://(?:localhost|127[.]0[.]0[.]1):3306/stockflow_mini_test(?:[?].*)?")
                || !"stockflow_test".equals(user) || password == null || password.isBlank()) {
            throw new IllegalStateException("The integration tests require the isolated StockFlow MySQL account and schema.");
        }
        TestPropertySourceUtils.addInlinedPropertiesToEnvironment(context,
                "spring.datasource.url=jdbc:mysql://127.0.0.1:3306/stockflow_mini_test",
                "spring.datasource.username=" + user,
                "spring.datasource.password=" + password);
    }
}
