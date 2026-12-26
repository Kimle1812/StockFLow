package org.example.stockflow.auth;

import static org.junit.jupiter.api.Assertions.*;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import org.example.stockflow.IsolatedMySql;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ContextConfiguration(initializers = IsolatedMySql.class)
class RegistrationIntegrationTest {
    private static final String ADDRESS = "stockflow-registration-it@example.invalid";
    private static final String PASSWORD = "test-password-only";
    private static final String ENDPOINT = "/api/v1/auth/register";

    @Autowired private TestRestTemplate http;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PasswordEncoder encoder;
    @Autowired private TransactionTemplate transactions;
    @Autowired private AuthService service;
    @Autowired private UserRepository users;
    @Autowired private RoleRepository roles;
    private String code;
    private boolean isolated;

    @BeforeEach
    void prepare() {
        assertEquals("stockflow_mini_test", jdbc.queryForObject("SELECT DATABASE()", String.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email <> ?", Integer.class, ADDRESS),
                "Refusing to alter bootstrap state while unrelated accounts exist");
        code = System.getenv("ADMIN_SETUP_CODE");
        assertNotNull(code, "Configure ADMIN_SETUP_CODE for registration integration tests");
        assertFalse(code.isBlank());
        isolated = true;
        clearTestFixture();
    }

    @AfterEach
    void cleanup() {
        if (isolated) clearTestFixture();
    }

    private void clearTestFixture() {
        jdbc.update("DELETE FROM users WHERE email = ?", ADDRESS);
        jdbc.update("UPDATE admin_bootstrap SET consumed = FALSE, failed_attempts = 0, blocked_until = NULL WHERE id = 1");
    }

    @Test
    void registersNormalizesHashesAndClosesRegistration() {
        Map<String, Object> request = valid();
        request.put("email", "  STOCKFLOW-REGISTRATION-IT@EXAMPLE.INVALID  ");
        request.put("role", "STAFF");
        request.put("status", "LOCKED");
        var response = post(request);
        assertStatus(201, response);
        String body = response.getBody();
        assertNotNull(body);
        assertFalse(body.contains(PASSWORD) || body.contains(code) || body.contains("passwordHash") || body.contains("setupCode") || body.contains("token"));
        assertTrue(body.contains(ADDRESS));
        assertEquals("ADMIN", jdbc.queryForObject("SELECT r.name FROM users u JOIN roles r ON r.id=u.role_id WHERE u.email=?", String.class, ADDRESS));
        assertEquals("ACTIVE", jdbc.queryForObject("SELECT status FROM users WHERE email=?", String.class, ADDRESS));
        assertTrue(encoder.matches(PASSWORD, jdbc.queryForObject("SELECT password_hash FROM users WHERE email=?", String.class, ADDRESS)));
        assertStatus(409, post(valid()));
        assertTrue(jdbc.queryForObject("SELECT consumed FROM admin_bootstrap WHERE id=1", Boolean.class));
    }

    @Test
    void validatesInputWithoutCreatingUsers() {
        Map<String, Object> wrong = Map.of("fullName", "", "email", "invalid", "password", "short",
                "confirmPassword", "different", "setupCode", "", "agreeTerms", false);
        assertStatus(400, post(wrong));
        var mismatch = valid();
        mismatch.put("confirmPassword", "different");
        assertStatus(400, post(mismatch));
        var longPassword = valid();
        longPassword.put("password", "ắ".repeat(30));
        longPassword.put("confirmPassword", "ắ".repeat(30));
        assertStatus(400, post(longPassword));
        assertEquals(0, count());
    }

    @ParameterizedTest
    @CsvSource({"fullName, ''", "email, ''", "email, invalid", "password, short",
            "password, ''", "confirmPassword, mismatch", "setupCode, ''", "agreeTerms, false"})
    void rejectsIndividualInvalidFields(String field, String value) {
        var request = valid();
        request.put(field, field.equals("agreeTerms") ? Boolean.valueOf(value) : value);
        var response = post(request);
        assertStatus(400, response);
        assertNotNull(response.getBody());
        assertTrue(response.getBody().contains("\"" + field + "\":"));
        assertEquals(0, count());
    }

    @Test
    void failedCodesArePersistedAndRateLimited() {
        var request = valid();
        request.put("setupCode", code + "-wrong");
        for (int attempt = 0; attempt < 5; attempt++) assertStatus(403, post(request));
        assertStatus(429, post(valid()));
        assertEquals(0, count());
    }

    @Test
    void concurrentRequestsOnlyCreateOneAdmin() throws Exception {
        var a = CompletableFuture.supplyAsync(() -> post(valid()).getStatusCode().value());
        var b = CompletableFuture.supplyAsync(() -> post(valid()).getStatusCode().value());
        int first = a.get(15, TimeUnit.SECONDS);
        int second = b.get(15, TimeUnit.SECONDS);
        assertTrue((first == 201 && second == 409) || (first == 409 && second == 201),
                () -> "Unexpected status pair: " + first + ", " + second);
        assertEquals(1, count());
    }

    @Test
    void duplicateEmailLeavesBootstrapUnconsumed() {
        jdbc.update("INSERT INTO users(full_name,email,password_hash,role_id,status,created_at,updated_at) " +
                "SELECT ?,?,?,id,'ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM roles WHERE name='STAFF'",
                "Registration integration test", ADDRESS, encoder.encode(PASSWORD));
        assertStatus(409, post(valid()));
        assertFalse(jdbc.queryForObject("SELECT consumed FROM admin_bootstrap WHERE id=1", Boolean.class));
        assertEquals(1, count());
    }

    @Test
    void rollbackRevertsBothUserAndBootstrapState() {
        transactions.executeWithoutResult(transaction -> {
            service.register(new RegisterRequest("Nguyễn Văn A", ADDRESS, PASSWORD, PASSWORD, true, code));
            assertEquals(1, count());
            assertTrue(jdbc.queryForObject("SELECT consumed FROM admin_bootstrap WHERE id=1", Boolean.class));
            transaction.setRollbackOnly();
        });
        assertEquals(0, count());
        assertFalse(jdbc.queryForObject("SELECT consumed FROM admin_bootstrap WHERE id=1", Boolean.class));
    }

    @Test
    void refusesRegistrationWhenSetupIsUnconfigured() {
        var unconfigured = new AuthService(jdbc, users, roles, encoder, "");
        RegistrationException error = assertThrows(RegistrationException.class, () ->
                transactions.executeWithoutResult(transaction -> unconfigured.register(
                        new RegisterRequest("Nguyễn Văn A", ADDRESS, PASSWORD, PASSWORD, true, code))));
        assertEquals(503, error.status.value());
        assertEquals(0, count());
    }

    private int count() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, ADDRESS);
    }

    private static void assertStatus(int expected, ResponseEntity<String> response) {
        assertEquals(expected, response.getStatusCode().value());
    }

    private ResponseEntity<String> post(Map<String, Object> request) {
        return http.postForEntity(ENDPOINT, request, String.class);
    }

    private Map<String, Object> valid() {
        return new HashMap<>(Map.of("fullName", "  Nguyễn Văn A  ", "email", ADDRESS,
                "password", PASSWORD, "confirmPassword", PASSWORD, "agreeTerms", true, "setupCode", code));
    }
}
