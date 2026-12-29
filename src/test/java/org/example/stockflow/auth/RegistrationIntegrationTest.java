package org.example.stockflow.auth;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.example.stockflow.IsolatedMySql;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ContextConfiguration;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ContextConfiguration(initializers = IsolatedMySql.class)
class RegistrationIntegrationTest {
    private static final String STAFF = "stockflow-registration-it@example.invalid";
    private static final String ADMIN = "stockflow-bootstrap-it@example.invalid";
    private static final String REJECTED = "stockflow-rejected-it@example.invalid";
    private static final String PASSWORD = "test-password-only";
    private static final String AUTH = "/api/v1/auth";
    private static final String ACCOUNTS = "/api/v1/admin/staff-accounts";

    @Autowired private TestRestTemplate http;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PasswordEncoder encoder;
    @Autowired private AdminBootstrap bootstrap;
    private boolean isolated;
    private boolean bootstrapWasConsumed;

    @BeforeEach
    void prepare() {
        assertEquals("stockflow_mini_test", jdbc.queryForObject("SELECT DATABASE()", String.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email IN (?, ?, ?) OR admin_slot=1",
                Integer.class, STAFF, ADMIN, REJECTED));
        bootstrapWasConsumed = Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT consumed FROM admin_bootstrap WHERE id=1", Boolean.class));
        assertFalse(bootstrapWasConsumed, "Use a test schema with an unconsumed ADMIN bootstrap");
        isolated = true;
    }

    @AfterEach
    void cleanup() {
        if (!isolated) return;
        jdbc.update("DELETE FROM users WHERE email IN (?, ?)", STAFF, REJECTED);
        jdbc.update("DELETE FROM users WHERE email=?", ADMIN);
        jdbc.update("UPDATE admin_bootstrap SET consumed=? WHERE id=1", bootstrapWasConsumed);
    }

    @Test
    void publicRegistrationCreatesPendingStaffWithHashedPassword() {
        Map<String, Object> request = registration("  STOCKFLOW-REGISTRATION-IT@EXAMPLE.INVALID  ");
        request.put("role", "ADMIN");
        request.put("status", "ACTIVE");
        request.put("setupCode", "ignored");
        JsonNode body = assertStatus(201, http.postForEntity(AUTH + "/register", request, JsonNode.class));
        assertEquals("STAFF", body.path("data").path("role").asText());
        assertEquals("PENDING", body.path("data").path("status").asText());
        assertEquals(STAFF, body.path("data").path("email").asText());
        assertFalse(body.toString().contains(PASSWORD) || body.path("data").has("passwordHash"));
        assertTrue(encoder.matches(PASSWORD, jdbc.queryForObject(
                "SELECT password_hash FROM users WHERE email=?", String.class, STAFF)));
        assertStatus(409, register(STAFF));
        assertEquals("ACCOUNT_PENDING", assertStatus(403, login(STAFF)).path("code").asText());
        assertFalse(jdbc.queryForObject("SELECT consumed FROM admin_bootstrap WHERE id=1", Boolean.class));
    }

    @Test
    void rejectsInvalidRegistrationWithoutWriting() {
        var invalid = registration(STAFF);
        invalid.put("confirmPassword", "mismatch");
        assertStatus(400, http.postForEntity(AUTH + "/register", invalid, JsonNode.class));
        invalid = registration(STAFF);
        invalid.put("agreeTerms", false);
        assertStatus(400, http.postForEntity(AUTH + "/register", invalid, JsonNode.class));
        invalid = registration(STAFF);
        invalid.put("password", "ắ".repeat(30));
        invalid.put("confirmPassword", "ắ".repeat(30));
        assertStatus(400, http.postForEntity(AUTH + "/register", invalid, JsonNode.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, STAFF));
    }

    @Test
    void concurrentRegistrationStoresOneAccount() throws Exception {
        var first = CompletableFuture.supplyAsync(() -> register(STAFF).getStatusCode().value());
        var second = CompletableFuture.supplyAsync(() -> register(STAFF).getStatusCode().value());
        assertEquals(610, first.get(15, TimeUnit.SECONDS) + second.get(15, TimeUnit.SECONDS));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, STAFF));
    }

    @Test
    void bootstrapOnlyOnceAndDatabaseEnforcesSingleAdmin() throws Exception {
        var first = CompletableFuture.supplyAsync(this::tryBootstrap);
        var second = CompletableFuture.supplyAsync(this::tryBootstrap);
        assertNotEquals(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE admin_slot=1", Integer.class));
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update("""
                INSERT INTO users(full_name,email,password_hash,role_id,status,created_at,updated_at)
                SELECT full_name,?,password_hash,role_id,status,created_at,updated_at FROM users WHERE email=?
                """, STAFF, ADMIN));
        assertStatus(201, register(STAFF));
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update("""
                UPDATE users SET role_id=(SELECT id FROM roles WHERE name='ADMIN') WHERE email=?
                """, STAFF));
        assertThrows(IllegalStateException.class, () -> bootstrap.initialize("Test Admin", REJECTED, PASSWORD));
    }

    @Test
    void concurrentApprovalOnlyTransitionsOnce() throws Exception {
        assertTrue(tryBootstrap());
        String admin = loginToken(ADMIN);
        long id = assertStatus(201, register(STAFF)).path("data").path("id").asLong();
        String approval = path(id, "approve");
        var first = CompletableFuture.supplyAsync(() -> request(HttpMethod.PATCH, approval, admin, null).getStatusCode().value());
        var second = CompletableFuture.supplyAsync(() -> request(HttpMethod.PATCH, approval, admin, null).getStatusCode().value());
        assertEquals(609, first.get(15, TimeUnit.SECONDS) + second.get(15, TimeUnit.SECONDS));
        var account = assertStatus(200, request(HttpMethod.GET, ACCOUNTS + "/" + id, admin, null));
        assertEquals("ACTIVE", account.path("status").asText());
        assertTrue(account.path("approvedBy").asLong() > 0);
        assertFalse(account.path("approvedAt").asText().isBlank());
    }

    @Test
    void concurrentApprovalAndRejectionKeepOnlyWinningMetadata() throws Exception {
        assertTrue(tryBootstrap());
        String admin = loginToken(ADMIN);
        long id = assertStatus(201, register(STAFF)).path("data").path("id").asLong();
        var approval = CompletableFuture.supplyAsync(() -> request(HttpMethod.PATCH, path(id, "approve"), admin, null));
        var rejection = CompletableFuture.supplyAsync(() ->
                request(HttpMethod.PATCH, path(id, "reject"), admin, Map.of("reason", "Audit comparison")));
        int approved = approval.get(15, TimeUnit.SECONDS).getStatusCode().value();
        int rejected = rejection.get(15, TimeUnit.SECONDS).getStatusCode().value();
        assertEquals(java.util.Set.of(200, 409), java.util.Set.of(approved, rejected));
        var result = assertStatus(200, request(HttpMethod.GET, ACCOUNTS + "/" + id, admin, null));
        assertEquals(approved == 200 ? "ACTIVE" : "REJECTED", result.path("status").asText());
        assertEquals(approved == 200, result.hasNonNull("approvedBy"));
        assertEquals(approved == 200, result.hasNonNull("approvedAt"));
        assertEquals(rejected == 200, result.hasNonNull("rejectedAt"));
    }

    @Test
    void staffCannotChangeOwnOrAnotherAccountAndApprovalUsesAuthenticatedAdmin() {
        assertTrue(tryBootstrap());
        String admin = loginToken(ADMIN);
        long adminId = assertStatus(200, request(HttpMethod.GET, AUTH + "/me", admin, null)).path("id").asLong();
        long id = assertStatus(201, register(STAFF)).path("data").path("id").asLong();
        long pending = assertStatus(201, register(REJECTED)).path("data").path("id").asLong();
        var approval = assertStatus(200, request(HttpMethod.PATCH, path(id, "approve"), admin,
                Map.of("approvedBy", id, "approved_by", id, "role", "ADMIN")));
        assertEquals(adminId, approval.path("approvedBy").asLong());
        String staff = loginToken(STAFF);
        assertEquals("FORBIDDEN", assertStatus(403, request(HttpMethod.GET, ACCOUNTS, staff, null)).path("code").asText());
        for (long target : new long[]{id, pending}) {
            for (String action : new String[]{"approve", "reject", "lock", "unlock"}) {
                assertStatus(403, request(HttpMethod.PATCH, path(target, action), staff,
                        Map.of("reason", "Denied action", "role", "ADMIN")));
            }
        }
        assertEquals("ACTIVE", jdbc.queryForObject("SELECT status FROM users WHERE id=?", String.class, id));
        assertEquals("PENDING", jdbc.queryForObject("SELECT status FROM users WHERE id=?", String.class, pending));
        assertEquals(adminId, jdbc.queryForObject("SELECT approved_by FROM users WHERE id=?", Long.class, id));
        assertEquals("STAFF", assertStatus(200, request(HttpMethod.GET, AUTH + "/me", staff, null)).path("role").asText());
    }

    @Test
    void approvalRejectionAndLockLifecycleUsesRealHttp() {
        assertTrue(tryBootstrap());
        String admin = loginToken(ADMIN);
        long id = assertStatus(201, register(STAFF)).path("data").path("id").asLong();
        long rejected = assertStatus(201, register(REJECTED)).path("data").path("id").asLong();
        assertEquals("ACCOUNT_PENDING", assertStatus(403, login(STAFF)).path("code").asText());
        assertStatus(401, request(HttpMethod.GET, ACCOUNTS, null, null));
        var result = assertStatus(200, request(HttpMethod.GET, ACCOUNTS + "?status=PENDING&search=" + STAFF, admin, null));
        assertEquals(1, result.path("total").asLong());
        assertEquals(id, result.path("items").get(0).path("id").asLong());

        assertStatus(400, request(HttpMethod.PATCH, path(rejected, "reject"), admin, Map.of("reason", " ")));
        assertStatus(200, request(HttpMethod.PATCH, path(rejected, "reject"), admin, Map.of("reason", "Incomplete application")));
        assertEquals("ACCOUNT_REJECTED", assertStatus(403, login(REJECTED)).path("code").asText());
        assertStatus(409, request(HttpMethod.PATCH, path(rejected, "approve"), admin, null));

        assertStatus(200, request(HttpMethod.PATCH, path(id, "approve"), admin, null));
        String old = loginToken(STAFF);
        assertStatus(403, request(HttpMethod.GET, ACCOUNTS, old, null));
        assertStatus(403, request(HttpMethod.PATCH, path(id, "lock"), old, null));
        long adminId = assertStatus(200, request(HttpMethod.GET, AUTH + "/me", admin, null)).path("id").asLong();
        assertStatus(404, request(HttpMethod.PATCH, path(adminId, "lock"), admin, null));

        assertStatus(200, request(HttpMethod.PATCH, path(id, "lock"), admin, null));
        assertEquals("ACCOUNT_LOCKED", assertStatus(403, login(STAFF)).path("code").asText());
        assertStatus(401, request(HttpMethod.GET, AUTH + "/me", old, null));
        assertStatus(200, request(HttpMethod.PATCH, path(id, "unlock"), admin, null));
        assertStatus(401, request(HttpMethod.GET, AUTH + "/me", old, null));
        assertStatus(200, request(HttpMethod.GET, AUTH + "/me", loginToken(STAFF), null));
    }

    private boolean tryBootstrap() {
        try {
            bootstrap.initialize("Test Admin", ADMIN, PASSWORD);
            return true;
        } catch (IllegalStateException expected) {
            return false;
        }
    }

    private static String path(long id, String action) {
        return ACCOUNTS + "/" + id + "/" + action;
    }

    private ResponseEntity<JsonNode> register(String email) {
        return http.postForEntity(AUTH + "/register", registration(email), JsonNode.class);
    }

    private static Map<String, Object> registration(String email) {
        return new HashMap<>(Map.of("fullName", "  Nguyễn Văn A  ", "email", email,
                "password", PASSWORD, "confirmPassword", PASSWORD, "agreeTerms", true));
    }

    private ResponseEntity<JsonNode> login(String email) {
        return http.postForEntity(AUTH + "/login", Map.of("email", email, "password", PASSWORD), JsonNode.class);
    }

    private String loginToken(String email) {
        String token = assertStatus(200, login(email)).path("accessToken").asText();
        assertFalse(token.isBlank());
        return token;
    }

    private ResponseEntity<JsonNode> request(HttpMethod method, String path, String token, Object body) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(path, method, new HttpEntity<>(body, headers), JsonNode.class);
    }

    private static JsonNode assertStatus(int status, ResponseEntity<JsonNode> response) {
        assertEquals(status, response.getStatusCode().value());
        return response.getBody();
    }
}
