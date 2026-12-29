package org.example.stockflow.auth;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.example.stockflow.IsolatedMySql;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ContextConfiguration;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ContextConfiguration(initializers = IsolatedMySql.class)
class ChangePasswordIntegrationTest {
    private static final String ADMIN = "password-admin-it@example.invalid";
    private static final String STAFF = "password-staff-it@example.invalid";
    private static final String CURRENT = "fixture-initial-only";
    private static final String NEXT = "Đổi mật khẩu thử";
    private static final String AUTH = "/api/v1/auth";
    private static final String CHANGE = AUTH + "/change-password";

    @Autowired private JdbcTemplate jdbc;
    @Autowired private TestRestTemplate http;
    @Autowired private PasswordEncoder encoder;
    @Autowired private StockFlowUserDetailsService details;
    @Autowired private JwtService tokens;
    private boolean seededAdmin;
    private boolean seededStaff;

    @BeforeEach
    void seed() {
        assertEquals("stockflow_mini_test", jdbc.queryForObject("SELECT DATABASE()", String.class));
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email IN (?, ?) OR admin_slot=1",
                Integer.class, ADMIN, STAFF));
        seededAdmin = insert(ADMIN, "ADMIN") == 1;
        seededStaff = insert(STAFF, "STAFF") == 1;
        assertTrue(seededAdmin && seededStaff);
        jdbc.update("""
                UPDATE users SET approved_by=(SELECT id FROM (SELECT id FROM users WHERE email=?) approving_admin),
                    approved_at=UTC_TIMESTAMP(6) WHERE email=?
                """, ADMIN, STAFF);
    }

    private int insert(String email, String role) {
        return jdbc.update("""
                INSERT INTO users(full_name,email,password_hash,role_id,status,created_at,updated_at,phone,address)
                SELECT 'Tên thử nghiệm',?,?,id,'ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),'0912345678','Hà Nội'
                FROM roles WHERE name=?
                """, email, encoder.encode(CURRENT), role);
    }

    @AfterEach
    void cleanup() {
        if (seededStaff) jdbc.update("DELETE FROM users WHERE email=?", STAFF);
        if (seededAdmin) jdbc.update("DELETE FROM users WHERE email=?", ADMIN);
    }

    @Test
    void bothRolesChangePasswordAndRevokeAllPriorSessions() {
        for (String email : List.of(ADMIN, STAFF)) {
            String actor = token(email, CURRENT);
            String second = token(email, CURRENT);
            String otherEmail = email.equals(ADMIN) ? STAFF : ADMIN;
            String otherHash = hash(otherEmail);
            long otherVersion = version(otherEmail);
            String beforeHash = hash(email);
            long beforeVersion = version(email);
            var stable = storedIdentity(email);
            var result = change(actor, form(CURRENT, NEXT));
            assertEquals(200, status(result));
            assertEquals(Set.of("message"), result.getBody().properties().stream().map(Map.Entry::getKey)
                    .collect(java.util.stream.Collectors.toSet()));
            assertTrue(!beforeHash.equals(hash(email)) && encoder.matches(NEXT, hash(email)), "New BCrypt hash verification failed");
            assertEquals(stable, storedIdentity(email));
            assertEquals(beforeVersion + 1, version(email));
            assertEquals(401, status(me(actor)));
            assertEquals(401, status(request(HttpMethod.GET, "/api/v1/categories", actor, null)));
            assertEquals(401, status(me(second)));
            assertEquals(401, status(login(email, CURRENT)));
            assertEquals(200, status(me(token(email, NEXT))));
            assertTrue(otherHash.equals(hash(otherEmail)), "The other account's hash changed");
            assertEquals(otherVersion, version(otherEmail));
        }
    }

    @Test
    void validationAndIncorrectCurrentPasswordPreserveTheSession() {
        String staff = token(STAFF, CURRENT);
        long version = version(STAFF);
        String hash = hash(STAFF);
        for (String field : List.of("currentPassword", "newPassword", "confirmPassword")) {
            var missing = new HashMap<>(form(CURRENT, NEXT));
            missing.remove(field);
            assertEquals(400, status(change(staff, missing)));
        }
        assertEquals("INVALID_CURRENT_PASSWORD", change(staff, form("incorrect-current", NEXT)).getBody().path("code").asText());
        assertEquals("PASSWORD_UNCHANGED", change(staff, form(CURRENT, CURRENT)).getBody().path("code").asText());
        assertEquals("PASSWORD_CONFIRMATION_MISMATCH", change(staff,
                Map.of("currentPassword", CURRENT, "newPassword", NEXT, "confirmPassword", "not-the-same")).getBody().path("code").asText());
        assertEquals(400, status(change(staff, form(CURRENT, "short"))));
        assertEquals("PASSWORD_POLICY_VIOLATION", change(staff, form(CURRENT, "ắ".repeat(25))).getBody().path("code").asText());
        for (String forbidden : List.of("userId", "email", "role", "status", "passwordHash", "tokenVersion")) {
            var payload = new HashMap<String, Object>(form(CURRENT, NEXT));
            payload.put(forbidden, jdbc.queryForObject("SELECT id FROM users WHERE email=?", Long.class, ADMIN));
            assertEquals(400, status(change(staff, payload)));
        }
        assertEquals(401, status(change(null, form(CURRENT, NEXT))));
        assertEquals(200, status(me(staff)));
        assertEquals(version, version(STAFF));
        assertTrue(hash.equals(hash(STAFF)), "Validation failures changed the password hash");
    }

    @Test
    void failedAttemptsArePerAccountAndSurviveLoggingInAgain() {
        String staff = token(STAFF, CURRENT);
        String before = hash(STAFF);
        long version = version(STAFF);
        for (int i = 0; i < 5; i++) assertEquals(400, status(change(staff, form("incorrect-current", NEXT))));
        String fresh = token(STAFF, CURRENT);
        assertEquals(429, status(change(fresh, form(CURRENT, NEXT))));
        assertEquals(200, status(me(fresh)));
        assertEquals(version, version(STAFF));
        assertTrue(before.equals(hash(STAFF)), "Rate limiting changed the hash");
        assertEquals("ACTIVE", jdbc.queryForObject("SELECT status FROM users WHERE email=?", String.class, STAFF));
        assertEquals(200, status(change(token(ADMIN, CURRENT), form(CURRENT, NEXT))));
    }

    @Test
    void concurrentChangesOnlyAllowOneRequestToCommit() throws Exception {
        String staff = token(STAFF, CURRENT);
        long initial = version(STAFF);
        String alternative = "fixture-alternative-only";
        var first = CompletableFuture.supplyAsync(() -> change(staff, form(CURRENT, NEXT)));
        var second = CompletableFuture.supplyAsync(() -> change(staff, form(CURRENT, alternative)));
        int left = status(first.get(15, TimeUnit.SECONDS));
        int right = status(second.get(15, TimeUnit.SECONDS));
        assertEquals(Set.of(200, 401), Set.of(left, right));
        assertEquals(initial + 1, version(STAFF));
        assertTrue(encoder.matches(left == 200 ? NEXT : alternative, hash(STAFF)));
        assertEquals(401, status(me(staff)));
    }

    @Test
    void changeRacingWithLogoutAndLockCannotResurrectAToken() throws Exception {
        String staff = token(STAFF, CURRENT);
        long initial = version(STAFF);
        var change = CompletableFuture.supplyAsync(() -> change(staff, form(CURRENT, NEXT)));
        int logout = status(request(HttpMethod.POST, AUTH + "/logout", staff, null));
        int password = status(change.get(15, TimeUnit.SECONDS));
        assertEquals(Set.of(200, 401), Set.of(logout, password));
        assertEquals(initial + 1, version(STAFF));
        assertEquals(401, status(change(staff, form(CURRENT, NEXT))));

        String current = password == 200 ? NEXT : CURRENT;
        String fresh = token(STAFF, current);
        String admin = token(ADMIN, CURRENT);
        long id = me(fresh).getBody().path("id").asLong();
        var racing = CompletableFuture.supplyAsync(() -> change(fresh, form(current, "another-fixture-password")));
        assertEquals(200, status(request(HttpMethod.PATCH, "/api/v1/admin/staff-accounts/" + id + "/lock", admin, null)));
        int changeStatus = status(racing.get(15, TimeUnit.SECONDS));
        assertTrue(Set.of(200, 401).contains(changeStatus));
        assertEquals(initial + (changeStatus == 200 ? 3 : 2), version(STAFF));
        assertEquals("LOCKED", jdbc.queryForObject("SELECT status FROM users WHERE email=?", String.class, STAFF));
        assertEquals(401, status(change(fresh, form(current, NEXT))));

        String adminSession = token(ADMIN, CURRENT);
        assertEquals(200, status(request(HttpMethod.POST, AUTH + "/logout", adminSession, null)));
        assertEquals(401, status(change(adminSession, form(CURRENT, NEXT))));
    }

    @Test
    void concurrentProfileEditAndPasswordChangePreserveCommittedWrites() throws Exception {
        String staff = token(STAFF, CURRENT);
        var profile = CompletableFuture.supplyAsync(() -> request(HttpMethod.PUT, "/api/v1/users/me", staff,
                Map.of("fullName", "Tên hồ sơ mới", "phone", "0987654321", "address", "Hải Phòng")));
        assertEquals(200, status(change(staff, form(CURRENT, NEXT))));
        int profileStatus = status(profile.get(15, TimeUnit.SECONDS));
        assertTrue(Set.of(200, 401).contains(profileStatus));
        String fresh = token(STAFF, NEXT);
        var read = request(HttpMethod.GET, "/api/v1/users/me", fresh, null).getBody();
        assertEquals(profileStatus == 200 ? "Tên hồ sơ mới" : "Tên thử nghiệm", read.path("fullName").asText());
        assertEquals(profileStatus == 200 ? "0987654321" : "0912345678", read.path("phone").asText());
        assertEquals(401, status(me(staff)));
    }

    @Test
    void verificationCompletedBeforePasswordChangeCannotIssueAUsableOldSession() {
        String existingSession = token(STAFF, CURRENT);
        var verified = (StockFlowUserDetailsService.LoginPrincipal) details.loadUserByUsername(STAFF);
        assertTrue(encoder.matches(CURRENT, verified.getPassword()));
        assertEquals(200, status(change(existingSession, form(CURRENT, NEXT))));
        String delayedLoginToken = tokens.issue(verified.user(), verified.tokenVersion()).accessToken();
        assertEquals(401, status(me(delayedLoginToken)));
        assertEquals(200, status(me(token(STAFF, NEXT))));
    }

    @Test
    void mysqlOverflowRollsBackHashVersionAndTimestamp() {
        jdbc.update("UPDATE users SET token_version=? WHERE email=?", Long.MAX_VALUE, STAFF);
        String staff = token(STAFF, CURRENT);
        String beforeHash = hash(STAFF);
        var beforeUpdated = jdbc.queryForObject("SELECT updated_at FROM users WHERE email=?", java.time.LocalDateTime.class, STAFF);
        var result = change(staff, form(CURRENT, NEXT));
        assertEquals(500, status(result));
        assertEquals("SERVER_ERROR", result.getBody().path("code").asText());
        assertTrue(beforeHash.equals(hash(STAFF)), "Failed update changed the hash");
        assertEquals(Long.MAX_VALUE, version(STAFF));
        assertEquals(beforeUpdated, jdbc.queryForObject("SELECT updated_at FROM users WHERE email=?", java.time.LocalDateTime.class, STAFF));
        assertEquals(200, status(me(staff)));
        assertEquals(401, status(login(STAFF, NEXT)));
    }

    private Map<String, Object> storedIdentity(String email) {
        return jdbc.queryForMap("""
                SELECT full_name,email,role_id,status,created_at,phone,address,approved_by,approved_at,
                    rejected_at,rejection_reason FROM users WHERE email=?
                """, email);
    }

    private String hash(String email) {
        return jdbc.queryForObject("SELECT password_hash FROM users WHERE email=?", String.class, email);
    }

    private long version(String email) {
        return jdbc.queryForObject("SELECT token_version FROM users WHERE email=?", Long.class, email);
    }

    private ResponseEntity<JsonNode> login(String email, String password) {
        return http.postForEntity(AUTH + "/login", Map.of("email", email, "password", password), JsonNode.class);
    }

    private String token(String email, String password) {
        var result = login(email, password);
        assertEquals(200, status(result));
        return result.getBody().path("accessToken").asText();
    }

    private ResponseEntity<JsonNode> me(String token) {
        return request(HttpMethod.GET, AUTH + "/me", token, null);
    }

    private static Map<String, String> form(String current, String next) {
        return Map.of("currentPassword", current, "newPassword", next, "confirmPassword", next);
    }

    private ResponseEntity<JsonNode> change(String token, Object payload) {
        return request(HttpMethod.POST, CHANGE, token, payload);
    }

    private ResponseEntity<JsonNode> request(HttpMethod method, String target, String token, Object payload) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(target, method, new HttpEntity<>(payload, headers), JsonNode.class);
    }

    private static int status(ResponseEntity<JsonNode> result) {
        return result.getStatusCode().value();
    }
}
