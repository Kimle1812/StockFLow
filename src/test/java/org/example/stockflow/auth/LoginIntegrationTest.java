package org.example.stockflow.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.*;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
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

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.hikari.connection-init-sql=SET SESSION innodb_lock_wait_timeout=3, SESSION lock_wait_timeout=3")
@ContextConfiguration(initializers = IsolatedMySql.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class LoginIntegrationTest {
    static final String ADMIN = "login-it-admin@example.invalid";
    static final String STAFF = "login-it-staff@example.invalid";
    static final String LOCKED = "login-it-locked@example.invalid";
    static final String PASSWORD = "fixture-login-only";
    static final String LOGIN = "/api/v1/auth/login";
    static final String ME = "/api/v1/auth/me";
    static final String LOGOUT = "/api/v1/auth/logout";
    static final String PROFILE = "/api/v1/users/me";
    static final String CATEGORIES = "/api/v1/categories";
    @Autowired JdbcTemplate jdbc;
    @Autowired PasswordEncoder encoder;
    @Autowired TestRestTemplate http;
    @Autowired StaffAccounts staffAccounts;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;
    @jakarta.persistence.PersistenceContext jakarta.persistence.EntityManager entityManager;
    final List<String> created = new ArrayList<>();

    @BeforeAll
    void createFixtures() {
        assertEquals("stockflow_mini_test", jdbc.queryForObject("SELECT DATABASE()", String.class));
        create(ADMIN, "ADMIN", "ACTIVE");
        create(STAFF, "STAFF", "ACTIVE");
        create(LOCKED, "STAFF", "LOCKED");
    }

    private void create(String email, String role, String status) {
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email));
        assertEquals(1, jdbc.update("""
                INSERT INTO users(full_name,email,password_hash,role_id,status,created_at,updated_at)
                SELECT ?,?,?,id,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM roles WHERE name=?
                """, "Login integration fixture", email, encoder.encode(PASSWORD), status, role));
        created.add(email);
    }

    @AfterAll
    void removeFixtures() {
        // Directly activated STAFF fixtures reference the ADMIN fixture through approved_by.
        for (int index = created.size() - 1; index >= 0; index--) {
            jdbc.update("DELETE FROM users WHERE email=?", created.get(index));
        }
    }

    @Test
    void authenticatesAdminAndNormalizesEmail() {
        String token = token(login(Map.of("email", "  " + ADMIN.toUpperCase(Locale.ROOT) + "  ", "password", PASSWORD)), "ADMIN");
        var current = me(token);
        assertEquals(HttpStatus.OK, current.getStatusCode());
        assertEquals(ADMIN, current.getBody().path("email").asText());
        assertFalse(current.getBody().has("passwordHash"));
    }

    @Test
    void employeeSearchCombinesStatusAndLiteralSubstringWithStablePagination() {
        String marker = "employee-query-" + UUID.randomUUID().toString().substring(0, 8);
        String active = marker + "-active@example.invalid";
        String pending = marker + "-pending@example.invalid";
        create(active, "STAFF", "ACTIVE");
        create(pending, "STAFF", "PENDING");
        jdbc.update("UPDATE users SET full_name=?,phone=? WHERE email=?", "Nguyễn %_! " + marker, "0912345678", active);
        String admin = loginToken(ADMIN, "ADMIN");
        String path = "/api/v1/admin/staff-accounts";
        assertEquals(1, employeeKeyword(admin, "  NGUYEN %_!  ").path("total").asInt());
        assertEquals(active, employeeKeyword(admin, "09123456").path("items").get(0).path("email").asText());
        assertEquals(1, employeeKeyword(admin, "%_!").path("total").asInt());
        assertEquals(0, employeeKeyword(admin, ADMIN).path("total").asInt());
        var all = categories(admin, path + "?keyword=" + marker + "&size=1", HttpMethod.GET).getBody();
        assertEquals(2, all.path("total").asInt());
        assertEquals(2, all.path("totalPages").asInt());
        assertEquals(pending, all.path("items").get(0).path("email").asText());
        var second = categories(admin, path + "?keyword=" + marker + "&size=1&page=1", HttpMethod.GET).getBody();
        assertEquals(active, second.path("items").get(0).path("email").asText());
        assertTrue(second.path("last").asBoolean());
        var outside = categories(admin, path + "?keyword=" + marker + "&size=1&page=2", HttpMethod.GET).getBody();
        assertTrue(outside.path("items").isEmpty());
        assertEquals(2, outside.path("total").asInt());
        assertEquals(1, categories(admin, path + "?keyword=" + marker + "&status=ACTIVE", HttpMethod.GET)
                .getBody().path("total").asInt());
        assertEquals(categories(admin, path + "/statistics", HttpMethod.GET).getBody(),
                categories(admin, path + "/statistics?keyword=missing&status=LOCKED", HttpMethod.GET).getBody());
    }

    @Test
    void employeeQueryRejectsInvalidAndAmbiguousParameters() {
        String admin = loginToken(ADMIN, "ADMIN");
        String path = "/api/v1/admin/staff-accounts";
        for (String query : List.of("page=-1", "page=", "page=1.5", "size=0", "size=101", "size=1&size=5",
                "status=", "status=active", "status=ALL", "page=2147483647&size=2", "page=2147483648",
                "keyword=x&keyword=y", "keyword=x&search=y", "sort=id", "keyword=" + "a".repeat(101))) {
            assertEquals(HttpStatus.BAD_REQUEST, categories(admin, path + "?" + query, HttpMethod.GET).getStatusCode(), query);
        }
    }

    private JsonNode employeeKeyword(String jwt, String text) {
        var uri = org.springframework.web.util.UriComponentsBuilder.fromPath("/api/v1/admin/staff-accounts")
                .queryParam("keyword", "{keyword}").encode().buildAndExpand(text).toUriString();
        var headers = new HttpHeaders();
        headers.setBearerAuth(jwt);
        var response = http.exchange(java.net.URI.create(http.getRootUri() + uri), HttpMethod.GET,
                new HttpEntity<>(headers), JsonNode.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        return response.getBody();
    }

    @Test
    void staffLockAndUnlockSerializeAndKeepBothOldSessionsRevoked() throws Exception {
        String email = "staff-access-" + UUID.randomUUID() + "@example.invalid";
        create(email, "STAFF", "ACTIVE");
        String admin = loginToken(ADMIN, "ADMIN");
        String first = loginToken(email, "STAFF");
        String second = loginToken(email, "STAFF");
        String id = Long.toString(me(first).getBody().path("id").asLong());
        String path = "/api/v1/admin/staff-accounts/" + id;
        long before = version(email);
        assertUnauthorized(patchEmployeeAccess(null, path + "/lock", null));
        assertEquals(HttpStatus.FORBIDDEN, patchEmployeeAccess(first, path + "/lock", null).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, patchEmployeeAccess(admin, path + "/lock", Map.of("status", "LOCKED")).getStatusCode());
        for (String invalid : List.of("0", "-1", "a", "1.5", "9223372036854775808")) {
            assertEquals(HttpStatus.BAD_REQUEST, patchEmployeeAccess(admin,
                    "/api/v1/admin/staff-accounts/" + invalid + "/lock", null).getStatusCode());
        }
        String adminPath = "/api/v1/admin/staff-accounts/" + me(admin).getBody().path("id").asLong();
        assertEquals(HttpStatus.NOT_FOUND, patchEmployeeAccess(admin, adminPath + "/lock", null).getStatusCode());
        for (String action : List.of("lock", "unlock")) {
            var start = new java.util.concurrent.CountDownLatch(1);
            var firstCall = CompletableFuture.supplyAsync(() -> accessAfterBarrier(start, admin, path + "/" + action));
            var secondCall = CompletableFuture.supplyAsync(() -> accessAfterBarrier(start, admin, path + "/" + action));
            start.countDown();
            assertEquals(Set.of(200, 409), new HashSet<>(List.of(firstCall.get(20, TimeUnit.SECONDS),
                    secondCall.get(20, TimeUnit.SECONDS))));
            assertEquals(before + 1, version(email));
            assertUnauthorized(me(first));
            assertUnauthorized(me(second));
            if ("lock".equals(action)) {
                var blocked = login(Map.of("email", email, "password", PASSWORD));
                assertEquals(HttpStatus.FORBIDDEN, blocked.getStatusCode());
                assertEquals("ACCOUNT_LOCKED", blocked.getBody().path("code").asText());
                assertFalse(blocked.getBody().has("accessToken"));
            }
        }
        assertEquals(HttpStatus.OK, me(loginToken(email, "STAFF")).getStatusCode());
        assertEquals(HttpStatus.OK, me(admin).getStatusCode());
    }

    @Test
    void staffStatusRollsBackStatusAndVersionAfterFlush() {
        String email = "staff-access-" + UUID.randomUUID() + "@example.invalid";
        create(email, "STAFF", "ACTIVE");
        String admin = loginToken(ADMIN, "ADMIN");
        String employee = loginToken(email, "STAFF");
        long id = me(employee).getBody().path("id").asLong();
        long adminId = me(admin).getBody().path("id").asLong();
        var transaction = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        String path = "/api/v1/admin/staff-accounts/" + id;
        for (var action : List.of(StaffAccounts.Action.LOCK, StaffAccounts.Action.UNLOCK)) {
            var before = jdbc.queryForMap("SELECT status,token_version,updated_at FROM users WHERE id=?", id);
            transaction.executeWithoutResult(status -> {
                staffAccounts.transition(id, adminId, action, null);
                entityManager.flush();
                var flushed = jdbc.queryForMap("SELECT status,token_version FROM users WHERE id=?", id);
                assertEquals(action == StaffAccounts.Action.LOCK ? "LOCKED" : "ACTIVE", flushed.get("status"));
                if (action == StaffAccounts.Action.LOCK) assertEquals(1, version(email));
                status.setRollbackOnly();
            });
            assertEquals(before, jdbc.queryForMap("SELECT status,token_version,updated_at FROM users WHERE id=?", id));
            if (action == StaffAccounts.Action.LOCK) {
                assertEquals(HttpStatus.OK, me(employee).getStatusCode());
                assertEquals(HttpStatus.OK, patchEmployeeAccess(admin, path + "/lock", null).getStatusCode());
            } else assertUnauthorized(me(employee));
        }
    }

    private int accessAfterBarrier(java.util.concurrent.CountDownLatch start, String token, String path) {
        try {
            assertTrue(start.await(5, TimeUnit.SECONDS));
            return patchEmployeeAccess(token, path, null).getStatusCode().value();
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            throw new AssertionError(failure);
        }
    }

    private ResponseEntity<JsonNode> patchEmployeeAccess(String token, String path, Object body) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(path, HttpMethod.PATCH, new HttpEntity<>(body, headers), JsonNode.class);
    }

    @Test
    void adminEmployeeEditPreservesSessionAndSerializesWithAccountLock() throws Exception {
        String email = "updated-staff-" + UUID.randomUUID() + "@example.invalid";
        create(email, "STAFF", "ACTIVE");
        String admin = loginToken(ADMIN, "ADMIN");
        String employee = loginToken(email, "STAFF");
        long id = me(employee).getBody().path("id").asLong();
        String path = "/api/v1/admin/staff-accounts/" + id;
        var payload = Map.of("fullName", "  Trần Văn Bình  ", "phone", " 0901234567 ", "address", " Hà Nội ");
        assertUnauthorized(putEmployee(null, Long.toString(id), payload));
        assertEquals(HttpStatus.FORBIDDEN, putEmployee(employee, Long.toString(id), payload).getStatusCode());
        var updated = putEmployee(admin, Long.toString(id), payload);
        assertEquals(HttpStatus.OK, updated.getStatusCode());
        assertEquals("Trần Văn Bình", updated.getBody().path("fullName").asText());
        assertEquals("0901234567", updated.getBody().path("phone").asText());
        assertEquals(email, updated.getBody().path("email").asText());
        assertFalse(updated.getBody().has("passwordHash") || updated.getBody().has("tokenVersion"));
        assertEquals(updated.getBody(), putEmployee(admin, Long.toString(id), payload).getBody());
        assertEquals("Trần Văn Bình", profile(HttpMethod.GET, employee, null).getBody().path("fullName").asText());
        assertEquals(0, version(email));
        var edit = CompletableFuture.supplyAsync(() ->
                putEmployee(admin, Long.toString(id), Map.of("fullName", "Nhân viên đã sửa")).getStatusCode());
        var lock = CompletableFuture.supplyAsync(() -> categories(admin, path + "/lock", HttpMethod.PATCH).getStatusCode());
        assertEquals(HttpStatus.OK, edit.get(20, TimeUnit.SECONDS));
        assertEquals(HttpStatus.OK, lock.get(20, TimeUnit.SECONDS));
        var detail = categories(admin, path, HttpMethod.GET).getBody();
        assertEquals("Nhân viên đã sửa", detail.path("fullName").asText());
        assertEquals("LOCKED", detail.path("status").asText());
        assertTrue(detail.path("phone").isNull() && detail.path("address").isNull());
        assertEquals(1, version(email));
        assertUnauthorized(me(employee));
    }

    @Test
    void employeeEditRejectsInvalidIdAndPayloadAndCannotTargetAdmin() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staffId = Long.toString(me(loginToken(STAFF, "STAFF")).getBody().path("id").asLong());
        var payload = Map.of("fullName", "Tên hợp lệ");
        for (String invalid : List.of("0", "-1", "foo", "1.5", "9223372036854775808")) {
            assertEquals(HttpStatus.BAD_REQUEST, putEmployee(admin, invalid, payload).getStatusCode());
        }
        var unknown = putEmployee(admin, "9223372036854775807", payload);
        var adminTarget = putEmployee(admin, Long.toString(me(admin).getBody().path("id").asLong()), payload);
        assertEquals(HttpStatus.NOT_FOUND, unknown.getStatusCode());
        assertEquals(unknown.getBody(), adminTarget.getBody());
        for (String field : List.of("email", "role", "status", "passwordHash", "tokenVersion", "approvedAt")) {
            assertEquals(HttpStatus.BAD_REQUEST,
                    putEmployee(admin, staffId, Map.of("fullName", "Tên hợp lệ", field, "test")).getStatusCode());
        }
        assertEquals(HttpStatus.BAD_REQUEST,
                putEmployee(admin, staffId, Map.of("fullName", "Tên hợp lệ", "phone", 901234567)).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, putEmployee(admin, staffId, Map.of("fullName", " ")).getStatusCode());
    }

    @Test
    void employeeCreationRollsBackAfterInsertHasBeenFlushed() {
        String email = "created-staff-" + UUID.randomUUID() + "@example.invalid";
        created.add(email);
        long adminId = me(loginToken(ADMIN, "ADMIN")).getBody().path("id").asLong();
        var transaction = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        transaction.executeWithoutResult(status -> {
            staffAccounts.create(adminId, new CreateStaffAccountRequest("Nhân viên thử", email,
                    null, null, PASSWORD, PASSWORD));
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email));
            status.setRollbackOnly();
        });
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email));
    }

    private ResponseEntity<JsonNode> putEmployee(String token, String id, Object payload) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/admin/staff-accounts/" + id, HttpMethod.PUT,
                new HttpEntity<>(payload, headers), JsonNode.class);
    }

    @Test
    void adminCreatesActiveStaffWithNormalizedProfileAndHashedPassword() {
        String email = "created-staff-" + UUID.randomUUID() + "@example.invalid";
        created.add(email);
        String admin = loginToken(ADMIN, "ADMIN");
        var payload = Map.of("fullName", "  Nguyễn Văn An  ", "email", " " + email.toUpperCase(Locale.ROOT) + " ",
                "phone", " 0901234567 ", "address", " Hà Nội ", "password", PASSWORD, "confirmPassword", PASSWORD);
        assertUnauthorized(createEmployee(null, payload));
        assertEquals(HttpStatus.FORBIDDEN, createEmployee(loginToken(STAFF, "STAFF"), payload).getStatusCode());
        var response = createEmployee(admin, payload);
        assertEquals(HttpStatus.CREATED, response.getStatusCode());
        var account = response.getBody();
        assertEquals(email, account.path("email").asText());
        assertEquals("Nguyễn Văn An", account.path("fullName").asText());
        assertEquals("ACTIVE", account.path("status").asText());
        assertEquals("STAFF", account.path("role").asText());
        assertEquals("0901234567", account.path("phone").asText());
        assertEquals("Hà Nội", account.path("address").asText());
        assertFalse(account.has("password") || account.has("passwordHash") || account.has("tokenVersion"));
        assertEquals(me(admin).getBody().path("id").asLong(), account.path("approvedBy").asLong());
        assertFalse(account.path("approvedAt").isNull());
        String hash = jdbc.queryForObject("SELECT password_hash FROM users WHERE email=?", String.class, email);
        assertTrue(encoder.matches(PASSWORD, hash));
        assertEquals(HttpStatus.OK, login(Map.of("email", email, "password", PASSWORD)).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, createEmployee(admin, payload).getStatusCode());
    }

    @Test
    void employeeCreationRejectsProtectedFieldsAndSerializesDuplicateEmailWithRegistration() throws Exception {
        String email = "created-staff-" + UUID.randomUUID() + "@example.invalid";
        created.add(email);
        String admin = loginToken(ADMIN, "ADMIN");
        var payload = Map.of("fullName", "Nhân viên thử nghiệm", "email", email,
                "password", PASSWORD, "confirmPassword", PASSWORD);
        for (String field : List.of("role", "status", "tokenVersion", "mustChangePassword", "approvedBy", "passwordHash")) {
            var extra = new HashMap<String, Object>(payload);
            extra.put(field, "test");
            assertEquals(HttpStatus.BAD_REQUEST, createEmployee(admin, extra).getStatusCode());
        }
        for (var invalid : List.of(Map.of("confirmPassword", "different-password"),
                Map.of("password", "ấ".repeat(25), "confirmPassword", "ấ".repeat(25)),
                Map.of("phone", 901234567))) {
            var rejected = new HashMap<String, Object>(payload);
            rejected.putAll(invalid);
            assertEquals(HttpStatus.BAD_REQUEST, createEmployee(admin, rejected).getStatusCode());
        }
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email));
        var publicRequest = new HashMap<String, Object>(payload);
        publicRequest.put("agreeTerms", true);
        var first = CompletableFuture.supplyAsync(() -> createEmployee(admin, payload).getStatusCode().value());
        var second = CompletableFuture.supplyAsync(() ->
                http.postForEntity("/api/v1/auth/register", publicRequest, JsonNode.class).getStatusCode().value());
        assertEquals(Set.of(201, 409), Set.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?", Integer.class, email));
    }

    private ResponseEntity<JsonNode> createEmployee(String token, Object payload) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/admin/staff-accounts", HttpMethod.POST, new HttpEntity<>(payload, headers), JsonNode.class);
    }

    @Test
    void employeeListAndStatisticsUseOnlyStaffAndPreserveAccounts() {
        String prefix = "employees-" + UUID.randomUUID().toString().substring(0, 8);
        var fixtureStatuses = List.of("ACTIVE", "PENDING", "LOCKED", "REJECTED");
        for (String status : fixtureStatuses) {
            create(prefix + "-" + status + "@example.invalid", "STAFF", status);
        }
        jdbc.update("""
                UPDATE users SET full_name='Nguyễn Văn An', phone='0901234567'
                WHERE email=?
                """, prefix + "-ACTIVE@example.invalid");
        var before = jdbc.queryForList("SELECT id,status,updated_at,token_version FROM users ORDER BY id");
        var totals = jdbc.queryForList("""
                SELECT status, COUNT(*) AS amount FROM users u JOIN roles r ON r.id=u.role_id
                WHERE r.name='STAFF' GROUP BY status
                """);
        String admin = loginToken(ADMIN, "ADMIN");
        String path = "/api/v1/admin/staff-accounts";
        var list = categories(admin, path + "?search=" + prefix, HttpMethod.GET);
        assertEquals(HttpStatus.OK, list.getStatusCode());
        var data = list.getBody();
        assertEquals(4, data.path("total").asInt());
        assertEquals(0, data.path("page").asInt());
        assertEquals(10, data.path("size").asInt());
        long previousId = Long.MAX_VALUE;
        var observed = new ArrayList<String>();
        for (var account : data.path("items")) {
            long id = account.path("id").asLong();
            assertTrue(id < previousId);
            previousId = id;
            observed.add(account.path("status").asText());
            assertFalse(account.has("passwordHash"));
            assertFalse(account.has("tokenVersion"));
            assertTrue(account.path("address").isNull());
            if ("ACTIVE".equals(account.path("status").asText())) {
                assertEquals("Nguyễn Văn An", account.path("fullName").asText());
                assertEquals("0901234567", account.path("phone").asText());
            } else {
                assertTrue(account.path("phone").isNull());
            }
        }
        assertEquals(List.of("REJECTED", "LOCKED", "PENDING", "ACTIVE"), observed);
        assertEquals(0, categories(admin, path + "?search=" + ADMIN, HttpMethod.GET).getBody().path("total").asInt());
        var response = categories(admin, path + "/statistics?status=ACTIVE&search=absent", HttpMethod.GET);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        var statistics = response.getBody();
        assertEquals(totals.stream().mapToLong(row -> ((Number) row.get("amount")).longValue()).sum(),
                statistics.path("total").asLong());
        for (var row : totals) {
            assertEquals(((Number) row.get("amount")).longValue(),
                    statistics.path(row.get("status").toString().toLowerCase(Locale.ROOT)).asLong(-1));
        }
        assertEquals(before, jdbc.queryForList("SELECT id,status,updated_at,token_version FROM users ORDER BY id"));
    }

    @Test
    void employeeReadEndpointsRequireActiveAdminAndRespectCors() {
        String staff = loginToken(STAFF, "STAFF");
        for (String path : List.of("/api/v1/admin/staff-accounts", "/api/v1/admin/staff-accounts/statistics")) {
            assertUnauthorized(categories(null, path, HttpMethod.GET));
            assertEquals(HttpStatus.FORBIDDEN, categories(staff, path + "?role=ADMIN", HttpMethod.GET).getStatusCode());
            var headers = new HttpHeaders();
            headers.setOrigin("http://localhost:5173");
            headers.setAccessControlRequestMethod(HttpMethod.GET);
            headers.setAccessControlRequestHeaders(List.of("authorization"));
            var allowed = http.exchange(path, HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class);
            assertTrue(allowed.getStatusCode().is2xxSuccessful());
            assertEquals("http://localhost:5173", allowed.getHeaders().getAccessControlAllowOrigin());
            headers.setOrigin("https://unconfigured.example.invalid");
            assertEquals(HttpStatus.FORBIDDEN,
                    http.exchange(path, HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class).getStatusCode());
        }
    }

    @Test
    void supplierListUsesRoleAndStableOrderWithoutChangingRows() {
        String prefix = "SUP-IT-" + UUID.randomUUID().toString().substring(0, 8);
        String active = prefix + "-A";
        String inactive = prefix + "-I";
        String older = prefix + "-O";
        try {
            jdbc.update("""
                    INSERT INTO suppliers(code,name,phone,status,created_at,updated_at) VALUES
                      (?,'Nhà cung cấp Hà Nội','0901234567','ACTIVE','2026-01-02','2026-01-03'),
                      (?,'Nhà cung cấp Hà Nội',NULL,'INACTIVE','2026-01-02','2026-01-03'),
                      (?,'Nhà cung cấp Hà Nội',NULL,'ACTIVE','2026-01-01','2026-01-03')
                    """, active, inactive, older);
            String snapshot = "SELECT * FROM suppliers WHERE code LIKE ? ORDER BY id";
            var before = jdbc.queryForList(snapshot, prefix + "%");
            var admin = supplierRequest(HttpMethod.GET, token(login(Map.of("email", ADMIN, "password", PASSWORD)), "ADMIN"), "");
            var staff = supplierRequest(HttpMethod.GET, token(login(Map.of("email", STAFF, "password", PASSWORD)), "STAFF"),
                    "?role=ADMIN");
            assertEquals(HttpStatus.OK, admin.getStatusCode());
            assertEquals(HttpStatus.OK, staff.getStatusCode());
            assertEquals(List.of(inactive, active, older), supplierCodes(admin.getBody(), prefix));
            assertEquals(List.of(active, older), supplierCodes(staff.getBody(), prefix));
            assertTrue(java.util.stream.StreamSupport.stream(staff.getBody().path("content").spliterator(), false)
                    .allMatch(row -> row.path("status").asText().equals("ACTIVE")));
            JsonNode row = java.util.stream.StreamSupport.stream(admin.getBody().path("content").spliterator(), false)
                    .filter(item -> active.equals(item.path("code").asText())).findFirst().orElseThrow();
            assertEquals("0901234567", row.path("phone").asText());
            assertEquals("Nhà cung cấp Hà Nội", row.path("name").asText());
            assertTrue(row.path("email").isNull());
            assertEquals(12, row.size());
            assertEquals(before, jdbc.queryForList(snapshot, prefix + "%"));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code LIKE ?", prefix + "%");
        }
    }

    @Test
    void supplierEndpointRejectsUnauthenticatedAndWriteRequests() {
        assertEquals(HttpStatus.UNAUTHORIZED, supplierRequest(HttpMethod.GET, null, "").getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, supplierRequest(HttpMethod.GET, "invalid", "").getStatusCode());
        String admin = token(login(Map.of("email", ADMIN, "password", PASSWORD)), "ADMIN");
        for (HttpMethod method : List.of(HttpMethod.PUT, HttpMethod.PATCH, HttpMethod.DELETE)) {
            assertEquals(HttpStatus.FORBIDDEN, supplierRequest(method, admin, "").getStatusCode());
        }
    }

    @Test
    void supplierCorsAllowsGetAndPostFromConfiguredOrigin() {
        var headers = new HttpHeaders();
        headers.setOrigin("http://localhost:5173");
        headers.setAccessControlRequestHeaders(List.of("Authorization"));
        headers.setAccessControlRequestMethod(HttpMethod.GET);
        var preflight = http.exchange("/api/v1/suppliers", HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class);
        assertEquals(HttpStatus.OK, preflight.getStatusCode());
        assertEquals("http://localhost:5173", preflight.getHeaders().getAccessControlAllowOrigin());
        assertEquals(List.of(HttpMethod.GET, HttpMethod.POST), preflight.getHeaders().getAccessControlAllowMethods());

        headers.setAccessControlRequestMethod(HttpMethod.POST);
        headers.setAccessControlRequestHeaders(List.of("Authorization", "Content-Type"));
        assertEquals(HttpStatus.OK,
                http.exchange("/api/v1/suppliers", HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class).getStatusCode());
        headers.setOrigin("https://outside-stockflow.example");
        assertEquals(HttpStatus.FORBIDDEN,
                http.exchange("/api/v1/suppliers", HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class).getStatusCode());
    }

    @Test
    void supplierCreationNormalizesDataAndKeepsDatabaseScope() {
        String code = "SUP-CREATE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            var data = Map.of("code", " " + code.toLowerCase(Locale.ROOT) + " ", "name", " Nhà cung cấp Hà Nội ",
                    "contactName", " Nguyễn An ", "phone", "0901234567", "email", " an@example.invalid ",
                    "address", " Hà Nội ", "taxCode", "0123456789-001", "description", "  ");
            var saved = postSupplier(admin, data);
            assertEquals(HttpStatus.CREATED, saved.getStatusCode());
            var row = saved.getBody();
            assertEquals(code, row.path("code").asText());
            assertEquals("Nhà cung cấp Hà Nội", row.path("name").asText());
            assertEquals("ACTIVE", row.path("status").asText());
            assertEquals("0901234567", row.path("phone").asText());
            assertEquals("0123456789-001", row.path("taxCode").asText());
            assertTrue(row.path("description").isNull());
            assertTrue(row.path("id").asLong() > 0);
            assertEquals(row.path("createdAt"), row.path("updatedAt"));
            assertEquals(List.of(code), supplierCodes(supplierRequest(HttpMethod.GET, staff, "").getBody(), code));
            assertEquals(List.of(code), supplierCodes(supplierRequest(HttpMethod.GET, admin, "").getBody(), code));
            assertEquals(HttpStatus.CREATED, postSupplier(admin, Map.of("code", code + "-B", "name", "Nhà cung cấp Hà Nội")).getStatusCode());
            assertEquals(HttpStatus.CONFLICT, postSupplier(admin, data).getStatusCode());
            jdbc.update("UPDATE suppliers SET status='INACTIVE' WHERE code=?", code);
            assertEquals("SUPPLIER_CODE_ALREADY_EXISTS", postSupplier(admin, data).getBody().path("code").asText());
            assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM suppliers WHERE code LIKE ?", Integer.class, code + "%"));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code LIKE ?", code + "%");
        }
    }

    @Test
    void supplierCreationRejectsInvalidAndUnauthorizedRequestsWithoutWriting() {
        String code = "SUP-BAD-" + UUID.randomUUID().toString().substring(0, 8);
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        var basic = Map.of("code", code, "name", "Test supplier");
        int before = jdbc.queryForObject("SELECT COUNT(*) FROM suppliers", Integer.class);
        assertEquals(HttpStatus.UNAUTHORIZED, postSupplier(null, basic).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, postSupplier("invalid", basic).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, postSupplier(staff, basic).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, postSupplier(staff, Map.of("code", code, "name", "Test", "role", "ADMIN")).getStatusCode());
        for (var invalid : List.<Map<String, Object>>of(
                Map.of("name", "Test"), Map.of("code", code), Map.of("name", "Test", "code", "  "),
                Map.of("name", "Test", "code", "ß" + code), Map.of("name", "Test", "code", "X".repeat(31)),
                Map.of("code", code, "name", " "), Map.of("code", code, "name", "a".repeat(151)),
                Map.of("code", code, "name", "Test", "contactName", "a".repeat(101)),
                Map.of("code", code, "name", "Test", "phone", "-----"),
                Map.of("code", code, "name", "Test", "phone", 123456789),
                Map.of("code", code, "name", "Test", "email", "invalid"),
                Map.of("code", code, "name", "Test", "address", "a".repeat(256)),
                Map.of("code", code, "name", "Test", "taxCode", "123"),
                Map.of("code", code, "name", "Test", "description", "a".repeat(501)),
                Map.of("code", code, "name", "Test", "id", 1),
                Map.of("code", code, "name", "Test", "createdAt", "2026-01-01"),
                Map.of("code", code, "name", "Test", "status", "INACTIVE"),
                Map.of("code", code, "name", "Test", "unexpected", true))) {
            var rejected = postSupplier(admin, invalid);
            assertEquals(HttpStatus.BAD_REQUEST, rejected.getStatusCode(), invalid.toString());
            assertEquals("VALIDATION_ERROR", rejected.getBody().path("code").asText());
        }
        assertEquals(before, jdbc.queryForObject("SELECT COUNT(*) FROM suppliers", Integer.class));
    }

    @Test
    void concurrentSupplierCreationStoresOneRowPerUniqueCode() throws Exception {
        String code = "SUP-RACE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            var data = Map.of("code", code, "name", "Supplier concurrency");
            var start = new CompletableFuture<Void>();
            var first = start.thenApplyAsync(ignored -> postSupplier(admin, data));
            var second = start.thenApplyAsync(ignored -> postSupplier(admin, data));
            start.complete(null);
            var statuses = List.of(first.get(15, TimeUnit.SECONDS).getStatusCode().value(),
                    second.get(15, TimeUnit.SECONDS).getStatusCode().value());
            assertEquals(List.of(201, 409), statuses.stream().sorted().toList());
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM suppliers WHERE code=?", Integer.class, code));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    private ResponseEntity<JsonNode> postSupplier(String token, Object data) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/suppliers", HttpMethod.POST, new HttpEntity<>(data, headers), JsonNode.class);
    }

    @Test
    void supplierSchemaEnforcesCodeNameAndExactStatus() {
        String code = "SUP-IT-" + UUID.randomUUID().toString().substring(0, 8);
        try {
            String insert = "INSERT INTO suppliers(code,name,created_at,updated_at) VALUES (?,?,NOW(6),NOW(6))";
            jdbc.update(insert, code, "Kiểm tra ràng buộc");
            assertEquals("ACTIVE", jdbc.queryForObject("SELECT status FROM suppliers WHERE code=?", String.class, code));
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> jdbc.update(insert, code, "Khác"));
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> jdbc.update(insert, null, "Thiếu mã"));
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () -> jdbc.update(insert, code + "-NULL", null));
            assertMySqlCheck("ck_suppliers_status",
                    () -> jdbc.update("UPDATE suppliers SET status='active' WHERE code=?", code));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    private ResponseEntity<JsonNode> supplierRequest(HttpMethod method, String token, String query) {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/suppliers" + query, method, new HttpEntity<>(headers), JsonNode.class);
    }

    @Test
    void supplierDetailUsesDatabaseVisibilityAndKeepsRowsUnchanged() {
        String code = "SUP-DETAIL-" + UUID.randomUUID().toString().substring(0, 8);
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        String lookup = "SELECT * FROM suppliers WHERE code LIKE ? ORDER BY id";
        try {
            jdbc.update("""
                    INSERT INTO suppliers(code,name,phone,tax_code,description,status,created_at,updated_at) VALUES
                      (?,'Nhà cung cấp Hà Nội','0901234567','0123456789-001','<b>ghi chú</b>','ACTIVE','2026-01-02','2026-01-03'),
                      (?,'Nhà cung cấp ngừng sử dụng',NULL,NULL,NULL,'INACTIVE','2026-01-02','2026-01-03')
                    """, code + "-A", code + "-I");
            var before = jdbc.queryForList(lookup, code + "%");
            long active = ((Number) before.get(0).get("id")).longValue();
            long inactive = ((Number) before.get(1).get("id")).longValue();
            var adminActive = supplierRequest(HttpMethod.GET, admin, "/" + active);
            var staffActive = supplierRequest(HttpMethod.GET, staff, "/" + active);
            assertEquals(HttpStatus.OK, adminActive.getStatusCode());
            assertEquals(HttpStatus.OK, staffActive.getStatusCode());
            assertEquals(adminActive.getBody(), staffActive.getBody());
            assertEquals("no-store", staffActive.getHeaders().getCacheControl());
            JsonNode body = staffActive.getBody();
            assertEquals(12, body.size());
            assertEquals("Nhà cung cấp Hà Nội", body.path("name").asText());
            assertEquals("0901234567", body.path("phone").asText());
            assertEquals("0123456789-001", body.path("taxCode").asText());
            assertEquals("<b>ghi chú</b>", body.path("description").asText());
            assertTrue(body.path("email").isNull());
            var adminInactive = supplierRequest(HttpMethod.GET, admin, "/" + inactive);
            assertEquals(HttpStatus.OK, adminInactive.getStatusCode());
            assertEquals("INACTIVE", adminInactive.getBody().path("status").asText());
            var hidden = supplierRequest(HttpMethod.GET, staff, "/" + inactive + "?role=ADMIN");
            var missing = supplierRequest(HttpMethod.GET, staff, "/" + Long.MAX_VALUE);
            assertEquals(HttpStatus.NOT_FOUND, hidden.getStatusCode());
            assertEquals(HttpStatus.NOT_FOUND, missing.getStatusCode());
            assertEquals(missing.getBody(), hidden.getBody());
            assertEquals("SUPPLIER_NOT_FOUND", hidden.getBody().path("code").asText());
            assertEquals(HttpStatus.NOT_FOUND, supplierRequest(HttpMethod.GET, admin, "/" + Long.MAX_VALUE).getStatusCode());
            assertEquals(before, jdbc.queryForList(lookup, code + "%"));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code LIKE ?", code + "%");
        }
    }

    @Test
    void supplierDetailRejectsInvalidIdsAndUnauthenticatedAccess() {
        String admin = loginToken(ADMIN, "ADMIN");
        for (String id : List.of("0", "-1", "abc", "1.5", "0x1", "9223372036854775808")) {
            var response = supplierRequest(HttpMethod.GET, admin, "/" + id);
            assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode(), id);
            assertEquals("INVALID_PARAMETER", response.getBody().path("code").asText());
        }
        assertEquals(HttpStatus.UNAUTHORIZED, supplierRequest(HttpMethod.GET, null, "/1").getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, supplierRequest(HttpMethod.GET, "invalid", "/1").getStatusCode());
        assertEquals(HttpStatus.OK, logout(admin).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, supplierRequest(HttpMethod.GET, admin, "/1").getStatusCode());
    }

    @Test
    void supplierDetailCorsAllowsGetAndPutFromConfiguredFrontends() {
        var headers = new HttpHeaders();
        headers.setOrigin("http://localhost:5173");
        headers.setAccessControlRequestHeaders(List.of("Authorization"));
        headers.setAccessControlRequestMethod(HttpMethod.GET);
        var response = http.exchange("/api/v1/suppliers/1", HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals(List.of(HttpMethod.GET, HttpMethod.PUT), response.getHeaders().getAccessControlAllowMethods());
        headers.setAccessControlRequestMethod(HttpMethod.PUT);
        headers.setAccessControlRequestHeaders(List.of("Authorization", "Content-Type"));
        assertEquals(HttpStatus.OK,
                http.exchange("/api/v1/suppliers/1", HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class).getStatusCode());
        headers.setAccessControlRequestMethod(HttpMethod.POST);
        assertEquals(HttpStatus.FORBIDDEN,
                http.exchange("/api/v1/suppliers/1", HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class).getStatusCode());
    }

    @Test
    void supplierUpdatePreservesIdentityAndStatusAndSkipsNoOp() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        String code = "SUP-UPDATE-" + UUID.randomUUID().toString().substring(0, 8);
        try {
            long id = insertSupplierForUpdate(code);
            var payload = Map.of("name", " Nhà cung cấp Hà Nội ", "phone", "0901234567",
                    "taxCode", "0123456789-001", "email", "  ");
            var before = supplierRequest(HttpMethod.GET, admin, "/" + id).getBody();
            assertEquals(HttpStatus.FORBIDDEN, putSupplier(staff, "" + id, payload).getStatusCode());
            assertEquals(HttpStatus.UNAUTHORIZED, putSupplier(null, "" + id, payload).getStatusCode());
            assertEquals(before, supplierRequest(HttpMethod.GET, admin, "/" + id).getBody());
            var update = putSupplier(admin, "" + id, payload);
            assertEquals(HttpStatus.OK, update.getStatusCode());
            var saved = update.getBody();
            assertEquals("Nhà cung cấp Hà Nội", saved.path("name").asText());
            assertEquals("0901234567", saved.path("phone").asText());
            assertEquals("0123456789-001", saved.path("taxCode").asText());
            assertTrue(saved.path("email").isNull());
            assertTrue(saved.path("description").isNull());
            for (String key : List.of("id", "code", "status", "createdAt")) assertEquals(before.path(key), saved.path(key));
            assertEquals("INACTIVE", saved.path("status").asText());
            assertNotEquals(before.path("updatedAt"), saved.path("updatedAt"));
            assertEquals(saved, putSupplier(admin, "" + id, payload).getBody());
            assertEquals(saved, supplierRequest(HttpMethod.GET, admin, "/" + id).getBody());
            assertEquals(HttpStatus.NOT_FOUND, supplierRequest(HttpMethod.GET, staff, "/" + id).getStatusCode());
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    @Test
    void supplierUpdateRejectsInvalidBodyAndIdsWithoutChangingData() {
        String admin = loginToken(ADMIN, "ADMIN");
        String code = "SUP-UPDATE-" + UUID.randomUUID().toString().substring(0, 8);
        try {
            long id = insertSupplierForUpdate(code);
            var before = jdbc.queryForMap("SELECT * FROM suppliers WHERE id=?", id);
            for (String field : List.of("code", "status", "id", "createdAt", "updatedAt", "role", "unknown")) {
                assertEquals(HttpStatus.BAD_REQUEST,
                        putSupplier(admin, "" + id, Map.of("name", "New name", field, "override")).getStatusCode(), field);
            }
            for (var data : List.<Map<String, Object>>of(Map.of(), Map.of("name", "  "), Map.of("name", "X".repeat(151)),
                    Map.of("name", "OK", "phone", 123456789), Map.of("name", "OK", "phone", "---"),
                    Map.of("name", "OK", "email", "invalid"), Map.of("name", "OK", "taxCode", "123"))) {
                assertEquals(HttpStatus.BAD_REQUEST, putSupplier(admin, "" + id, data).getStatusCode());
            }
            for (String invalid : List.of("0", "-1", "1.2", "abc", "9223372036854775808")) {
                assertEquals(HttpStatus.BAD_REQUEST, putSupplier(admin, invalid, Map.of("name", "OK")).getStatusCode());
            }
            assertEquals(HttpStatus.NOT_FOUND, putSupplier(admin, Long.toString(Long.MAX_VALUE), Map.of("name", "OK")).getStatusCode());
            assertEquals(before, jdbc.queryForMap("SELECT * FROM suppliers WHERE id=?", id));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    @Test
    void supplierUpdateWaitsForRowLockAndSerializesIdenticalRequests() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        String code = "SUP-UPDATE-" + UUID.randomUUID().toString().substring(0, 8);
        try {
            long id = insertSupplierForUpdate(code);
            var data = Map.of("name", "Tên dưới khóa");
            try (var connection = jdbc.getDataSource().getConnection();
                 var update = connection.prepareStatement("UPDATE suppliers SET name='Lock holder' WHERE id=?")) {
                connection.setAutoCommit(false);
                update.setLong(1, id);
                update.executeUpdate();
                var first = CompletableFuture.supplyAsync(() -> putSupplier(admin, "" + id, data));
                var second = CompletableFuture.supplyAsync(() -> putSupplier(admin, "" + id, data));
                assertThrows(java.util.concurrent.TimeoutException.class, () -> first.get(300, TimeUnit.MILLISECONDS));
                assertFalse(second.isDone());
                connection.commit();
                var one = first.get(10, TimeUnit.SECONDS);
                var two = second.get(10, TimeUnit.SECONDS);
                assertEquals(HttpStatus.OK, one.getStatusCode());
                assertEquals(HttpStatus.OK, two.getStatusCode());
                assertEquals(one.getBody().path("updatedAt"), two.getBody().path("updatedAt"));
                assertEquals("Tên dưới khóa", jdbc.queryForObject("SELECT name FROM suppliers WHERE id=?", String.class, id));
            }
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    private long insertSupplierForUpdate(String code) {
        jdbc.update("""
                INSERT INTO suppliers(code,name,email,description,status,created_at,updated_at)
                VALUES (?,'Before','old@example.invalid','Old note','INACTIVE','2026-01-01','2026-01-02')
                """, code);
        return jdbc.queryForObject("SELECT id FROM suppliers WHERE code=?", Long.class, code);
    }

    @Test
    void supplierStatusLifecyclePreservesDataAndRoleVisibility() {
        String code = "SUP-STATUS-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            long id = insertSupplierForUpdate(code);
            String path = "/" + id;
            var before = supplierRequest(HttpMethod.GET, admin, path).getBody();
            var active = patchSupplier(admin, "" + id, Map.of("status", "ACTIVE"));
            assertEquals(HttpStatus.OK, active.getStatusCode());
            assertEquals("ACTIVE", active.getBody().path("status").asText());
            assertEquals(active.getBody(), supplierRequest(HttpMethod.GET, staff, path).getBody());
            var inactive = patchSupplier(admin, "" + id, Map.of("status", "INACTIVE"));
            assertEquals(HttpStatus.OK, inactive.getStatusCode());
            var stopped = inactive.getBody();
            assertEquals("INACTIVE", stopped.path("status").asText());
            assertEquals(stopped, patchSupplier(admin, "" + id, Map.of("status", "INACTIVE")).getBody());
            assertEquals(stopped, supplierRequest(HttpMethod.GET, admin, path).getBody());
            assertNotEquals(active.getBody().path("updatedAt"), stopped.path("updatedAt"));
            before.fieldNames().forEachRemaining(field -> {
                if (!List.of("status", "updatedAt").contains(field)) assertEquals(before.path(field), stopped.path(field), field);
            });
            assertEquals(HttpStatus.NOT_FOUND, supplierRequest(HttpMethod.GET, staff, path).getStatusCode());
            assertEquals(List.of(), supplierCodes(supplierRequest(HttpMethod.GET, staff, "").getBody(), code));
            assertEquals(List.of(code), supplierCodes(supplierRequest(HttpMethod.GET, admin, "").getBody(), code));
            assertEquals(HttpStatus.CONFLICT, postSupplier(admin, Map.of("code", code, "name", "Another")).getStatusCode());
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM suppliers WHERE code=?", Integer.class, code));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    @Test
    void supplierStatusRequiresAdminAndStrictTarget() {
        String code = "SUP-STATUS-" + UUID.randomUUID().toString().substring(0, 8);
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            String id = Long.toString(insertSupplierForUpdate(code));
            var before = supplierRequest(HttpMethod.GET, admin, "/" + id).getBody();
            var valid = Map.of("status", "ACTIVE");
            assertEquals(HttpStatus.UNAUTHORIZED, patchSupplier(null, id, valid).getStatusCode());
            assertEquals(HttpStatus.UNAUTHORIZED, patchSupplier("invalid", id, valid).getStatusCode());
            assertEquals(HttpStatus.FORBIDDEN, patchSupplier(staff, id, valid).getStatusCode());
            for (Object target : List.of(0, true, List.of("ACTIVE"), Map.of("name", "ACTIVE"),
                    "active", " ACTIVE ", "", "ARCHIVED")) {
                assertEquals(HttpStatus.BAD_REQUEST, patchSupplier(admin, id, Map.of("status", target)).getStatusCode());
            }
            assertEquals(HttpStatus.BAD_REQUEST, patchSupplier(admin, id, Map.of()).getStatusCode());
            assertEquals(HttpStatus.BAD_REQUEST, patchSupplier(admin, id, Collections.singletonMap("status", null)).getStatusCode());
            for (String forbidden : List.of("id", "code", "name", "role", "createdAt", "updatedAt", "other")) {
                assertEquals(HttpStatus.BAD_REQUEST,
                        patchSupplier(admin, id, Map.of("status", "ACTIVE", forbidden, "ignored")).getStatusCode());
            }
            assertEquals(HttpStatus.BAD_REQUEST, patchSupplier(admin, "0", valid).getStatusCode());
            assertEquals(HttpStatus.NOT_FOUND, patchSupplier(admin, Long.toString(Long.MAX_VALUE), valid).getStatusCode());
            assertEquals(before, supplierRequest(HttpMethod.GET, admin, "/" + id).getBody());
            assertEquals(HttpStatus.OK, logout(admin).getStatusCode());
            assertEquals(HttpStatus.UNAUTHORIZED, patchSupplier(admin, id, valid).getStatusCode());
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    @Test
    void supplierStatusCorsIsSpecificToPatchAndConfiguredOrigin() {
        var headers = new HttpHeaders();
        headers.setOrigin("http://localhost:5173");
        headers.setAccessControlRequestHeaders(List.of("Authorization", "Content-Type"));
        headers.setAccessControlRequestMethod(HttpMethod.PATCH);
        String path = "/api/v1/suppliers/1/status";
        var response = http.exchange(path, HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals(List.of(HttpMethod.PATCH), response.getHeaders().getAccessControlAllowMethods());
        headers.setOrigin("https://outside-stockflow.example");
        assertEquals(HttpStatus.FORBIDDEN, http.exchange(path, HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class).getStatusCode());
    }

    @Test
    void supplierStatusSerializesSameAndOppositeTargets() throws Exception {
        String code = "SUP-STATUS-" + UUID.randomUUID().toString().substring(0, 8);
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            String id = Long.toString(insertSupplierForUpdate(code));
            assertEquals(HttpStatus.OK, patchSupplier(admin, id, Map.of("status", "ACTIVE")).getStatusCode());
            var start = new CompletableFuture<Void>();
            var first = start.thenApplyAsync(ignored -> patchSupplier(admin, id, Map.of("status", "INACTIVE")));
            var second = start.thenApplyAsync(ignored -> patchSupplier(admin, id, Map.of("status", "INACTIVE")));
            start.complete(null);
            var one = first.get(10, TimeUnit.SECONDS);
            var two = second.get(10, TimeUnit.SECONDS);
            assertEquals(HttpStatus.OK, one.getStatusCode());
            assertEquals(HttpStatus.OK, two.getStatusCode());
            assertEquals(one.getBody(), two.getBody());

            var next = new CompletableFuture<Void>();
            var activate = next.thenApplyAsync(ignored -> patchSupplier(admin, id, Map.of("status", "ACTIVE")));
            var stop = next.thenApplyAsync(ignored -> patchSupplier(admin, id, Map.of("status", "INACTIVE")));
            next.complete(null);
            var on = activate.get(10, TimeUnit.SECONDS).getBody();
            var off = stop.get(10, TimeUnit.SECONDS).getBody();
            assertEquals("ACTIVE", on.path("status").asText());
            assertEquals("INACTIVE", off.path("status").asText());
            assertNotEquals(on.path("updatedAt"), off.path("updatedAt"));
            // Each write advances the row timestamp under the lock. HTTP response order is irrelevant.
            var onTime = java.time.LocalDateTime.parse(on.path("updatedAt").asText());
            var offTime = java.time.LocalDateTime.parse(off.path("updatedAt").asText());
            var last = onTime.isAfter(offTime) ? on : off;
            assertEquals(last, supplierRequest(HttpMethod.GET, admin, "/" + id).getBody());
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code=?", code);
        }
    }

    @Test
    void supplierStatusSharesPutRowLockAndDoesNotBlockOtherSuppliersOrCommittedReads() throws Exception {
        String code = "SUP-STATUS-" + UUID.randomUUID().toString().substring(0, 8);
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            long id = insertSupplierForUpdate(code);
            long other = insertSupplierForUpdate(code + "-B");
            assertEquals(HttpStatus.OK, patchSupplier(admin, "" + id, Map.of("status", "ACTIVE")).getStatusCode());
            try (var connection = jdbc.getDataSource().getConnection();
                 var lock = connection.prepareStatement("UPDATE suppliers SET status='INACTIVE' WHERE id=?")) {
                connection.setAutoCommit(false);
                lock.setLong(1, id);
                lock.executeUpdate();
                var waiting = CompletableFuture.supplyAsync(() -> putSupplier(admin, "" + id, Map.of("name", "Concurrent edit")));
                assertThrows(java.util.concurrent.TimeoutException.class, () -> waiting.get(300, TimeUnit.MILLISECONDS));
                assertEquals(HttpStatus.OK, patchSupplier(admin, "" + other, Map.of("status", "ACTIVE")).getStatusCode());
                assertEquals(HttpStatus.OK, supplierRequest(HttpMethod.GET, staff, "/" + id).getStatusCode());
                assertTrue(supplierCodes(supplierRequest(HttpMethod.GET, staff, "").getBody(), code).contains(code));
                connection.commit();
                assertEquals("INACTIVE", waiting.get(10, TimeUnit.SECONDS).getBody().path("status").asText());
            }
            assertEquals(HttpStatus.NOT_FOUND, supplierRequest(HttpMethod.GET, staff, "/" + id).getStatusCode());
            assertFalse(supplierCodes(supplierRequest(HttpMethod.GET, staff, "").getBody(), code).contains(code));
            var putting = CompletableFuture.supplyAsync(() -> putSupplier(admin, "" + id, Map.of("name", "Final edit")));
            var patching = CompletableFuture.supplyAsync(() -> patchSupplier(admin, "" + id, Map.of("status", "ACTIVE")));
            assertEquals(HttpStatus.OK, putting.get(10, TimeUnit.SECONDS).getStatusCode());
            assertEquals(HttpStatus.OK, patching.get(10, TimeUnit.SECONDS).getStatusCode());
            var finalRow = supplierRequest(HttpMethod.GET, admin, "/" + id).getBody();
            assertEquals("Final edit", finalRow.path("name").asText());
            assertEquals("ACTIVE", finalRow.path("status").asText());
            assertEquals(code, finalRow.path("code").asText());
            assertEquals("2026-01-01T00:00:00", finalRow.path("createdAt").asText());
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code IN (?, ?)", code, code + "-B");
        }
    }

    private ResponseEntity<JsonNode> patchSupplier(String token, String id, Object body) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/suppliers/" + id + "/status", HttpMethod.PATCH, new HttpEntity<>(body, headers), JsonNode.class);
    }

    private ResponseEntity<JsonNode> putSupplier(String token, String id, Object body) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/suppliers/" + id, HttpMethod.PUT, new HttpEntity<>(body, headers), JsonNode.class);
    }

    private List<String> supplierCodes(JsonNode data, String prefix) {
        var content = data.path("content");
        assertTrue(content.isArray());
        List<String> codes = new ArrayList<>();
        for (JsonNode row : content) {
            String code = row.path("code").asText();
            if (code.startsWith(prefix)) codes.add(code);
        }
        return codes;
    }

    @Test
    void supplierSearchPaginationAndStatisticsRespectRoleAndKeepDataUnchanged() {
        String prefix = "SUP-QUERY-" + UUID.randomUUID().toString().substring(0, 8);
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        var initial = supplierRequest(HttpMethod.GET, admin, "/statistics").getBody();
        try {
            jdbc.update("""
                    INSERT INTO suppliers(code,name,phone,email,status,created_at,updated_at) VALUES
                    (?,'Đồ uống Hà Nội','0908152367','unique-qa@example.invalid','ACTIVE','2026-01-02','2026-01-03'),
                    (?,'Hàng 100%_!',NULL,NULL,'ACTIVE','2026-01-02','2026-01-03'),
                    (?,'Hàng 100AB',NULL,'unique-qa@example.invalid','INACTIVE','2026-01-02','2026-01-03')
                    """, prefix + "-A", prefix + "-B", prefix + "-I");
            String snapshot = "SELECT * FROM suppliers WHERE code LIKE ? ORDER BY id";
            var before = jdbc.queryForList(snapshot, prefix + "%");
            var first = supplierRequest(HttpMethod.GET, admin, "?keyword=" + prefix + "&size=2").getBody();
            assertEquals(List.of(prefix + "-I", prefix + "-B"), supplierCodes(first, prefix));
            assertEquals(0, first.path("page").asInt());
            assertEquals(2, first.path("size").asInt());
            assertEquals(3, first.path("totalElements").asInt());
            assertEquals(2, first.path("totalPages").asInt());
            assertTrue(first.path("first").asBoolean());
            assertFalse(first.path("last").asBoolean());
            var next = supplierRequest(HttpMethod.GET, admin, "?keyword=" + prefix + "&size=2&page=1").getBody();
            assertEquals(List.of(prefix + "-A"), supplierCodes(next, prefix));
            assertTrue(next.path("last").asBoolean());
            var outside = supplierRequest(HttpMethod.GET, admin, "?keyword=" + prefix + "&size=2&page=4").getBody();
            assertEquals(List.of(), supplierCodes(outside, prefix));
            assertEquals(3, outside.path("totalElements").asInt());
            assertEquals(4, outside.path("page").asInt());
            assertEquals(List.of(prefix + "-A"), supplierCodes(supplierKeyword(admin, "  ha noi  ").getBody(), prefix));
            assertEquals(List.of(prefix + "-A"), supplierCodes(supplierKeyword(admin, "08152").getBody(), prefix));
            assertEquals(List.of(prefix + "-A"), supplierCodes(supplierKeyword(staff, "UNIQUE-QA").getBody(), prefix));
            for (String literal : List.of("100%", "100%_!", "_!", "!")) {
                assertEquals(List.of(prefix + "-B"), supplierCodes(supplierKeyword(admin, literal).getBody(), prefix));
            }
            assertEquals(List.of(prefix + "-I"), supplierCodes(
                    supplierRequest(HttpMethod.GET, admin, "?keyword=" + prefix + "&status=INACTIVE").getBody(), prefix));
            assertEquals(List.of(), supplierCodes(supplierKeyword(admin, "nonexistent-query-fixture").getBody(), prefix));
            assertEquals(HttpStatus.FORBIDDEN, supplierRequest(HttpMethod.GET, staff, "?status=INACTIVE").getStatusCode());
            var adminStats = supplierRequest(HttpMethod.GET, admin, "/statistics?status=ACTIVE&keyword=missing").getBody();
            var staffStats = supplierRequest(HttpMethod.GET, staff, "/statistics").getBody();
            assertEquals(initial.path("total").asLong() + 3, adminStats.path("total").asLong());
            assertEquals(initial.path("active").asLong() + 2, staffStats.path("total").asLong());
            assertEquals(staffStats.path("total"), staffStats.path("active"));
            assertEquals(initial.path("inactive").asLong() + 1, adminStats.path("inactive").asLong());
            assertFalse(staffStats.has("inactive"));
            assertEquals(before, jdbc.queryForList(snapshot, prefix + "%"));
        } finally {
            jdbc.update("DELETE FROM suppliers WHERE code LIKE ?", prefix + "%");
        }
    }

    @Test
    void supplierQueryRejectsAmbiguousParametersAndStatisticsRequiresAuthentication() {
        String admin = loginToken(ADMIN, "ADMIN");
        for (String query : List.of("?status=", "?status=ALL", "?status=active", "?status=1",
                "?status=ACTIVE&status=INACTIVE", "?keyword=a&keyword=b",
                "?page=", "?page=-1", "?page=2.1", "?page=2147483648", "?page=2147483647&size=2", "?page=0&page=1",
                "?size=", "?size=0", "?size=101", "?size=1.5", "?size=1&size=2", "?sort=createdAt,desc")) {
            assertEquals(HttpStatus.BAD_REQUEST, supplierRequest(HttpMethod.GET, admin, query).getStatusCode(), query);
        }
        assertEquals(HttpStatus.BAD_REQUEST, supplierKeyword(admin, "a".repeat(101)).getStatusCode());
        assertEquals(10, supplierKeyword(admin, "  ").getBody().path("size").asInt());
        assertEquals(100, supplierRequest(HttpMethod.GET, admin, "?size=100").getBody().path("size").asInt());
        assertEquals(HttpStatus.UNAUTHORIZED, supplierRequest(HttpMethod.GET, null, "/statistics").getStatusCode());
    }

    private ResponseEntity<JsonNode> supplierKeyword(String token, String keyword) {
        var headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return http.exchange("/api/v1/suppliers?keyword={keyword}", HttpMethod.GET,
                new HttpEntity<>(headers), JsonNode.class, keyword);
    }

    @Test
    void clientCannotOverrideRoleOrStatus() {
        String token = token(login(Map.of("email", STAFF, "password", PASSWORD, "role", "ADMIN", "status", "LOCKED")), "STAFF");
        assertEquals("STAFF", me(token).getBody().path("role").asText());
        assertEquals("ACTIVE", jdbc.queryForObject("SELECT status FROM users WHERE email=?", String.class, STAFF));
    }

    @Test
    void rejectsUnknownWrongAndLockedCredentials() {
        var wrong = login(Map.of("email", ADMIN, "password", "wrong"));
        var unknown = login(Map.of("email", "unknown-login@example.invalid", "password", "wrong"));
        assertEquals(HttpStatus.UNAUTHORIZED, wrong.getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, unknown.getStatusCode());
        assertEquals(wrong.getBody(), unknown.getBody());
        assertEquals(HttpStatus.UNAUTHORIZED, login(Map.of("email", LOCKED, "password", "wrong")).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, login(Map.of("email", LOCKED, "password", PASSWORD)).getStatusCode());
    }

    @Test
    void validatesRequiredFieldsAndEmail() {
        for (var invalid : List.of(Map.of("email", "", "password", PASSWORD),
                Map.of("email", "invalid", "password", PASSWORD), Map.of("email", ADMIN, "password", ""))) {
            assertEquals(HttpStatus.BAD_REQUEST, login(invalid).getStatusCode());
        }
    }

    @Test
    void rejectsMissingMalformedTamperedExpiredAndForeignTokens() throws Exception {
        String valid = token(login(Map.of("email", ADMIN, "password", PASSWORD)), "ADMIN");
        String[] pieces = valid.split("[.]");
        String tampered = pieces[0] + "." + pieces[1] + "." + (pieces[2].charAt(0) == 'A' ? "B" : "A") + pieces[2].substring(1);
        byte[] local = Base64.getDecoder().decode(System.getenv("JWT_SECRET"));
        byte[] foreign = new byte[32];
        new SecureRandom().nextBytes(foreign);
        String subject = SignedJWT.parse(valid).getJWTClaimsSet().getSubject();
        assertUnauthorized(me(null));
        for (String invalid : List.of("invalid", tampered, signed(subject, Instant.now().minusSeconds(30), local),
                signed(subject, Instant.now().plusSeconds(300), foreign))) {
            assertUnauthorized(me(invalid));
            assertUnauthorized(createEmployee(invalid, Map.of()));
            assertUnauthorized(putEmployee(invalid, "1", Map.of("fullName", "Tên thử")));
            assertUnauthorized(categories(invalid, CATEGORIES, HttpMethod.GET));
            assertUnauthorized(categories(invalid, "/api/v1/products", HttpMethod.GET));
            assertUnauthorized(productKeyword(invalid, "Nước"));
            assertUnauthorized(categories(invalid, "/api/v1/products/statistics", HttpMethod.GET));
            assertUnauthorized(categories(invalid, "/api/v1/products/1", HttpMethod.GET));
            assertUnauthorized(putProduct(invalid, "1", productUpdateDraft(1, "Tên thử")));
            assertUnauthorized(patchProduct(invalid, "1", Map.of("status", "INACTIVE")));
            assertUnauthorized(postProduct(invalid, productRaceDraft(1)));
            assertUnauthorized(categories(invalid, CATEGORIES, HttpMethod.POST));
            assertUnauthorized(patchCategory(invalid, "1", Map.of("status", "INACTIVE")));
            assertUnauthorized(putCategory(invalid, "1", Map.of("name", "Phiên không hợp lệ")));
            assertUnauthorized(logout(invalid));
            assertUnauthorized(profile(HttpMethod.GET, invalid, null));
            var headers = new HttpHeaders();
            headers.setBearerAuth(invalid);
            assertUnauthorized(http.exchange("/api/v1/auth/change-password", HttpMethod.POST,
                    new HttpEntity<>(Map.of("currentPassword", PASSWORD, "newPassword", "fixture-new-password",
                            "confirmPassword", "fixture-new-password"), headers), JsonNode.class));
        }
        assertUnauthorized(logout(null));
        Arrays.fill(local, (byte) 0);
    }

    @Test
    void categoriesAreFilteredInTheApiAndSortedStablyWithoutMutation() {
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM categories", Integer.class));
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        assertEquals(200, categories(admin, CATEGORIES, HttpMethod.GET).getStatusCode().value());
        assertTrue(categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content").isEmpty());
        try {
            insertCategory("CAT-IT-OLD", "Văn phòng phẩm", "ACTIVE", "2026-01-01 08:00:00.000000");
            insertCategory("CAT-IT-HIDDEN", "Danh mục ngừng sử dụng", "INACTIVE", "2026-01-02 08:00:00.000000");
            insertCategory("CAT-IT-TIE", "Đồ uống", "ACTIVE", "2026-01-02 08:00:00.000000");
            var before = jdbc.queryForList("SELECT * FROM categories ORDER BY id");
            var all = categories(admin, CATEGORIES, HttpMethod.GET);
            assertEquals(200, all.getStatusCode().value());
            var rows = all.getBody().path("content");
            assertEquals(List.of("CAT-IT-TIE", "CAT-IT-HIDDEN", "CAT-IT-OLD"), categoryCodes(rows));
            assertEquals("Đồ uống", rows.get(0).path("name").asText());
            assertEquals("ACTIVE", rows.get(0).path("status").asText());
            assertEquals("INACTIVE", rows.get(1).path("status").asText());
            assertTrue(rows.get(0).path("description").isNull());
            assertTrue(rows.get(0).path("id").asLong() > rows.get(1).path("id").asLong());
            assertEquals("2026-01-02T08:00:00", rows.get(0).path("createdAt").asText());
            assertEquals(rows.get(0).path("createdAt"), rows.get(0).path("updatedAt"));
            assertEquals(7, rows.get(0).size());

            assertEquals(403, categories(staff, CATEGORIES + "?status=INACTIVE", HttpMethod.GET).getStatusCode().value());
            var filtered = categories(staff, CATEGORIES + "?role=ADMIN", HttpMethod.GET);
            assertEquals(200, filtered.getStatusCode().value());
            assertEquals(List.of("CAT-IT-TIE", "CAT-IT-OLD"), categoryCodes(filtered.getBody().path("content")));
            assertEquals(403, categories(admin, CATEGORIES, HttpMethod.DELETE).getStatusCode().value());
            assertEquals(before, jdbc.queryForList("SELECT * FROM categories ORDER BY id"));
            jdbc.update("DELETE FROM categories WHERE code IN ('CAT-IT-OLD','CAT-IT-TIE')");
            var emptyForStaff = categories(staff, CATEGORIES, HttpMethod.GET);
            assertEquals(200, emptyForStaff.getStatusCode().value());
            assertTrue(emptyForStaff.getBody().path("content").isEmpty());
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('CAT-IT-OLD','CAT-IT-HIDDEN','CAT-IT-TIE')");
        }
    }

    @Test
    void onlyAdminCanCreateAndStaffCanReadThePersistedCategory() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        var draft = Map.of("code", "  cat-create-form  ", "name", "  Đồ uống kiểm thử  ", "description", "  ");
        try {
            assertUnauthorized(postCategory(null, draft));
            assertEquals(403, postCategory(staff, draft).getStatusCode().value());
            assertEquals(0, categoryCount("CAT-CREATE-FORM"));
            assertEquals(200, me(staff).getStatusCode().value());

            var response = postCategory(admin, draft);
            assertEquals(201, response.getStatusCode().value());
            var saved = response.getBody();
            assertEquals("CAT-CREATE-FORM", saved.path("code").asText());
            assertEquals("Đồ uống kiểm thử", saved.path("name").asText());
            assertEquals("ACTIVE", saved.path("status").asText());
            assertTrue(saved.path("description").isNull());
            assertTrue(saved.path("id").asLong() > 0);
            assertEquals(saved.path("createdAt"), saved.path("updatedAt"));
            assertEquals(jdbc.queryForObject("SELECT updated_at FROM categories WHERE code='CAT-CREATE-FORM'",
                    java.time.LocalDateTime.class), java.time.LocalDateTime.parse(saved.path("updatedAt").asText()));
            assertEquals(saved, categories(staff, CATEGORIES, HttpMethod.GET).getBody().path("content").get(0));

            assertEquals(200, logout(admin).getStatusCode().value());
            assertUnauthorized(postCategory(admin, draft));
            assertEquals(1, categoryCount("CAT-CREATE-FORM"));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code='CAT-CREATE-FORM'");
        }
    }

    @Test
    void validatesNormalizedCategoryFieldsAndRejectsSystemFields() {
        String admin = loginToken(ADMIN, "ADMIN");
        for (String code : List.of("", "  ", "A".repeat(31), "DM 001", "DM@001", "ß-01")) {
            assertEquals(400, postCategory(admin, Map.of("code", code, "name", "Không lưu mã")).getStatusCode().value());
        }
        for (String name : List.of("", "  ", "ồ".repeat(101))) {
            assertEquals(400, postCategory(admin, Map.of("code", "CAT-CREATE-INVALID", "name", name)).getStatusCode().value());
        }
        assertEquals(400, postCategory(admin, Map.of("code", "CAT-CREATE-INVALID", "name", "Đủ tên",
                "description", "ễ".repeat(501))).getStatusCode().value());
        for (String field : List.of("id", "status", "createdAt", "updatedAt", "role")) {
            assertEquals(400, postCategory(admin, Map.of("code", "CAT-CREATE-INVALID",
                    "name", "Không lưu trường hệ thống", field, "INACTIVE")).getStatusCode().value());
        }
        assertEquals(0, categoryCount("CAT-CREATE-INVALID"));
        String boundaryCode = "X".repeat(30);
        try {
            var response = postCategory(admin, Map.of("code", " " + boundaryCode + " ", "name", "ê".repeat(100),
                    "description", "📦".repeat(500)));
            assertEquals(201, response.getStatusCode().value());
            assertEquals("📦".repeat(500), response.getBody().path("description").asText());
        } finally {
            jdbc.update("DELETE FROM categories WHERE code=?", boundaryCode);
        }
    }

    @Test
    void rejectsDuplicateCodeAndCollatedNameIncludingInactiveRows() {
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            insertCategory("CAT-CREATE-EXISTS", "Đồ uống đã có", "INACTIVE", "2026-01-01 00:00:00");
            var code = postCategory(admin, Map.of("code", " cat-create-exists ", "name", "Khác tên"));
            assertCategoryConflict(code, "CATEGORY_CODE_ALREADY_EXISTS", "code");
            var name = postCategory(admin, Map.of("code", "CAT-CREATE-NEW", "name", "ĐO UONG ĐA CO"));
            assertCategoryConflict(name, "CATEGORY_NAME_ALREADY_EXISTS", "name");
            assertCategoryConflict(postCategory(admin, Map.of("code", "CAT-CREATE-NEW", "name", "Đồ uống đã có")),
                    "CATEGORY_NAME_ALREADY_EXISTS", "name");
            assertEquals(1, categoryCount("CAT-CREATE-EXISTS"));
            assertEquals(0, categoryCount("CAT-CREATE-NEW"));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('CAT-CREATE-EXISTS','CAT-CREATE-NEW')");
        }
    }

    @Test
    void concurrentCategoryCreationLeavesOneRowPerUniqueKey() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            assertConcurrentCategoryConflict(admin,
                    Map.of("code", "CAT-CREATE-RACE-CODE", "name", "Trùng mã một"),
                    Map.of("code", "cat-create-race-code", "name", "Trùng mã hai"),
                    "CATEGORY_CODE_ALREADY_EXISTS", "code");
            assertEquals(1, categoryCount("CAT-CREATE-RACE-CODE"));

            assertConcurrentCategoryConflict(admin,
                    Map.of("code", "CAT-CREATE-RACE-NAME-A", "name", "Trùng tên đồng thời"),
                    Map.of("code", "CAT-CREATE-RACE-NAME-B", "name", "TRUNG TEN ĐONG THOI"),
                    "CATEGORY_NAME_ALREADY_EXISTS", "name");
            assertEquals(1, categoryCount("CAT-CREATE-RACE-NAME-A") + categoryCount("CAT-CREATE-RACE-NAME-B"));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('CAT-CREATE-RACE-CODE','CAT-CREATE-RACE-NAME-A','CAT-CREATE-RACE-NAME-B')");
        }
    }

    private void assertConcurrentCategoryConflict(String admin, Map<String, String> first, Map<String, String> second,
                                                   String conflictCode, String field) throws Exception {
        var a = CompletableFuture.supplyAsync(() -> postCategory(admin, first));
        var b = CompletableFuture.supplyAsync(() -> postCategory(admin, second));
        var responseA = a.get(15, TimeUnit.SECONDS);
        var responseB = b.get(15, TimeUnit.SECONDS);
        assertEquals(Set.of(201, 409), Set.of(responseA.getStatusCode().value(), responseB.getStatusCode().value()));
        var conflict = responseA.getStatusCode().value() == 409 ? responseA : responseB;
        assertCategoryConflict(conflict, conflictCode, field);
    }

    private static void assertCategoryConflict(ResponseEntity<JsonNode> response, String code, String field) {
        assertEquals(409, response.getStatusCode().value());
        assertEquals(code, response.getBody().path("code").asText());
        assertTrue(response.getBody().path("errors").hasNonNull(field));
    }

    private int categoryCount(String code) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM categories WHERE code=?", Integer.class, code);
    }

    @Test
    void updateCategoryPreservesIdentityStatusAndSortingAndSkipsUnchangedWrites() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("EDIT-OLDER", "Tên cũ", "INACTIVE", "2026-01-01 08:00:00");
            insertCategory("EDIT-NEWER", "Danh mục mới hơn", "ACTIVE", "2026-01-02 08:00:00");
            long id = categoryId("EDIT-OLDER");
            var original = categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content").get(1);
            var unchanged = putCategory(admin, "" + id, Map.of("name", " Tên cũ ", "description", " "));
            assertEquals(200, unchanged.getStatusCode().value());
            assertEquals(original, unchanged.getBody());
            var edited = putCategory(admin, "" + id, Map.of("name", " Tên cũ ", "description", " Mô tả tiếng Việt "));
            assertEquals(200, edited.getStatusCode().value());
            assertEquals("Mô tả tiếng Việt", edited.getBody().path("description").asText());
            assertNotEquals(original.get("updatedAt"), edited.getBody().get("updatedAt"));
            for (String field : List.of("id", "code", "status", "createdAt"))
                assertEquals(original.get(field), edited.getBody().get(field));
            var renamed = putCategory(admin, "" + id, Map.of("name", "  Tên mới  "));
            assertEquals(200, renamed.getStatusCode().value());
            assertEquals("Tên mới", renamed.getBody().path("name").asText());
            assertTrue(renamed.getBody().path("description").isNull());
            assertEquals(List.of("EDIT-NEWER", "EDIT-OLDER"), categoryCodes(categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content")));
            assertEquals(List.of("EDIT-NEWER"), categoryCodes(categories(staff, CATEGORIES, HttpMethod.GET).getBody().path("content")));
            assertEquals(1, categoryCount("EDIT-OLDER"));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('EDIT-OLDER','EDIT-NEWER')");
        }
    }

    @Test
    void categoryUpdateRejectsUnauthorizedInvalidAndProtectedFields() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("EDIT-VALIDATION", "Giữ dữ liệu", "ACTIVE", "2026-01-01 08:00:00");
            String id = "" + categoryId("EDIT-VALIDATION");
            var body = Map.of("name", "Tên hợp lệ");
            assertUnauthorized(putCategory(null, id, body));
            assertEquals(403, putCategory(staff, id, body).getStatusCode().value());
            assertEquals(200, me(staff).getStatusCode().value());
            for (String invalid : List.of("0", "-1", "abc", "9223372036854775808")) {
                assertEquals(400, putCategory(admin, invalid, body).getStatusCode().value());
            }
            var missing = putCategory(admin, "" + Long.MAX_VALUE, body);
            assertEquals(404, missing.getStatusCode().value());
            assertEquals("CATEGORY_NOT_FOUND", missing.getBody().path("code").asText());
            for (String name : List.of("", "  ", "ộ".repeat(101))) {
                var invalid = putCategory(admin, id, Map.of("name", name));
                assertEquals(400, invalid.getStatusCode().value());
                assertTrue(invalid.getBody().path("errors").hasNonNull("name"));
            }
            assertEquals(400, putCategory(admin, id, Map.of("name", "Tên hợp lệ", "description", "📦".repeat(501))).getStatusCode().value());
            for (String field : List.of("code", "status", "id", "role", "createdAt", "updatedAt"))
                assertEquals(400, putCategory(admin, id, Map.of("name", "Tên hợp lệ", field, "không ghi")).getStatusCode().value());
            assertEquals("Giữ dữ liệu", jdbc.queryForObject("SELECT name FROM categories WHERE code='EDIT-VALIDATION'", String.class));
            var max = putCategory(admin, id, Map.of("name", "ộ".repeat(100), "description", "📦".repeat(500)));
            assertEquals(200, max.getStatusCode().value());
            assertEquals("📦".repeat(500), max.getBody().path("description").asText());
            assertEquals(200, logout(admin).getStatusCode().value());
            assertUnauthorized(putCategory(admin, id, body));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code='EDIT-VALIDATION'");
        }
    }

    @Test
    void categoryUpdateSerializesSameIdAndRejectsConcurrentDuplicateNames() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            insertCategory("EDIT-RACE-A", "Danh mục thứ nhất", "ACTIVE", "2026-01-01 08:00:00");
            insertCategory("EDIT-RACE-B", "Đồ uống", "INACTIVE", "2026-01-02 08:00:00");
            String a = "" + categoryId("EDIT-RACE-A");
            String b = "" + categoryId("EDIT-RACE-B");
            for (String duplicate : List.of("Đồ uống", "ĐỒ UỐNG", "ĐO UONG"))
                assertCategoryConflict(putCategory(admin, a, Map.of("name", duplicate)), "CATEGORY_NAME_ALREADY_EXISTS", "name");
            var one = CompletableFuture.supplyAsync(() -> putCategory(admin, a, Map.of("name", "Tên cạnh tranh")));
            var two = CompletableFuture.supplyAsync(() -> putCategory(admin, b, Map.of("name", "TEN CANH TRANH")));
            var left = one.get(15, TimeUnit.SECONDS);
            var right = two.get(15, TimeUnit.SECONDS);
            assertEquals(Set.of(200, 409), Set.of(left.getStatusCode().value(), right.getStatusCode().value()));
            assertCategoryConflict(left.getStatusCode().value() == 409 ? left : right, "CATEGORY_NAME_ALREADY_EXISTS", "name");
            String lostRow = left.getStatusCode().value() == 409 ? "EDIT-RACE-A" : "EDIT-RACE-B";
            String original = left.getStatusCode().value() == 409 ? "Danh mục thứ nhất" : "Đồ uống";
            assertEquals(original, jdbc.queryForObject("SELECT name FROM categories WHERE code=?", String.class, lostRow));

            var first = CompletableFuture.supplyAsync(() -> putCategory(admin, a, Map.of("name", "Tên sau một", "description", "Một")));
            var second = CompletableFuture.supplyAsync(() -> putCategory(admin, a, Map.of("name", "Tên sau hai", "description", "Hai")));
            var firstResult = first.get(15, TimeUnit.SECONDS);
            var secondResult = second.get(15, TimeUnit.SECONDS);
            assertEquals(200, firstResult.getStatusCode().value());
            assertEquals(200, secondResult.getStatusCode().value());
            var written = jdbc.queryForMap("SELECT name,description,status FROM categories WHERE code='EDIT-RACE-A'");
            var latest = java.time.LocalDateTime.parse(firstResult.getBody().path("updatedAt").asText())
                    .isAfter(java.time.LocalDateTime.parse(secondResult.getBody().path("updatedAt").asText()))
                    ? firstResult.getBody() : secondResult.getBody();
            assertEquals(latest.path("name").asText(), written.get("name"));
            assertEquals(latest.path("description").asText(), written.get("description"));
            assertEquals("ACTIVE", written.get("status"));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('EDIT-RACE-A','EDIT-RACE-B')");
        }
    }

    @Test
    void categoryStatusAllowsPatchPreflightFromConfiguredFrontend() {
        var headers = new HttpHeaders();
        headers.setOrigin("http://localhost:5173");
        headers.setAccessControlRequestMethod(HttpMethod.PATCH);
        headers.setAccessControlRequestHeaders(List.of("Authorization", "Content-Type"));
        var response = http.exchange(CATEGORIES + "/1/status", HttpMethod.OPTIONS,
                new HttpEntity<>(headers), Void.class);
        assertEquals(200, response.getStatusCode().value());
        assertEquals("http://localhost:5173", response.getHeaders().getAccessControlAllowOrigin());
        assertEquals(List.of(HttpMethod.PATCH), response.getHeaders().getAccessControlAllowMethods());
    }

    @Test
    void categoryStatusLifecyclePreservesIdentityAndFiltersStaff() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("STATUS-LIFECYCLE", "Danh mục trạng thái", "ACTIVE", "2026-01-01 08:00:00");
            String id = Long.toString(categoryId("STATUS-LIFECYCLE"));
            var initial = categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content").get(0);
            var disabled = patchCategory(admin, id, Map.of("status", "INACTIVE"));
            assertEquals(200, disabled.getStatusCode().value());
            var row = disabled.getBody();
            for (String field : List.of("id", "code", "name", "description", "createdAt")) {
                assertEquals(initial.get(field), row.get(field));
            }
            assertEquals("INACTIVE", row.path("status").asText());
            assertNotEquals(initial.get("updatedAt"), row.get("updatedAt"));
            assertEquals(row, patchCategory(admin, id, Map.of("status", "INACTIVE")).getBody());
            assertEquals(row, categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content").get(0));
            assertTrue(categories(staff, CATEGORIES, HttpMethod.GET).getBody().path("content").isEmpty());
            assertCategoryConflict(postCategory(admin, Map.of("code", "STATUS-LIFECYCLE", "name", "Danh mục khác")),
                    "CATEGORY_CODE_ALREADY_EXISTS", "code");
            assertCategoryConflict(postCategory(admin, Map.of("code", "STATUS-OTHER", "name", "Danh mục trạng thái")),
                    "CATEGORY_NAME_ALREADY_EXISTS", "name");
            var enabled = patchCategory(admin, id, Map.of("status", "ACTIVE"));
            assertEquals(200, enabled.getStatusCode().value());
            assertEquals("ACTIVE", enabled.getBody().path("status").asText());
            assertNotEquals(row.get("updatedAt"), enabled.getBody().get("updatedAt"));
            assertEquals(enabled.getBody(), patchCategory(admin, id, Map.of("status", "ACTIVE")).getBody());
            assertEquals(enabled.getBody(), categories(staff, CATEGORIES, HttpMethod.GET).getBody().path("content").get(0));
            assertEquals(1, categoryCount("STATUS-LIFECYCLE"));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code='STATUS-LIFECYCLE'");
        }
    }

    @Test
    void categoryStatusRejectsInvalidRequestsAndUnauthorizedWrites() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("STATUS-VALIDATION", "Danh mục kiểm tra", "ACTIVE", "2026-01-01 08:00:00");
            String id = Long.toString(categoryId("STATUS-VALIDATION"));
            var valid = Map.of("status", "INACTIVE");
            var before = jdbc.queryForMap("SELECT * FROM categories WHERE id=?", Long.parseLong(id));
            assertUnauthorized(patchCategory(null, id, valid));
            assertEquals(403, patchCategory(staff, id, valid).getStatusCode().value());
            assertEquals(200, me(staff).getStatusCode().value());
            for (String invalidId : List.of("0", "-1", "abc", "9223372036854775808")) {
                assertEquals(400, patchCategory(admin, invalidId, valid).getStatusCode().value());
            }
            var missing = patchCategory(admin, Long.toString(Long.MAX_VALUE), valid);
            assertEquals(404, missing.getStatusCode().value());
            assertEquals("CATEGORY_NOT_FOUND", missing.getBody().path("code").asText());
            assertEquals(400, patchCategory(admin, id, Map.of()).getStatusCode().value());
            var nullStatus = new java.util.HashMap<String, Object>();
            nullStatus.put("status", null);
            assertEquals(400, patchCategory(admin, id, nullStatus).getStatusCode().value());
            for (Object invalidStatus : List.of("", "active", " ACTIVE ", "DELETED", 0, 1, true, List.of("ACTIVE"), Map.of())) {
                assertEquals(400, patchCategory(admin, id, Map.of("status", invalidStatus)).getStatusCode().value());
            }
            for (String field : List.of("code", "name", "description", "id", "createdAt", "updatedAt", "role")) {
                assertEquals(400, patchCategory(admin, id, Map.of("status", "INACTIVE", field, "ignored")).getStatusCode().value());
            }
            assertEquals(403, categories(admin, CATEGORIES + "/" + id, HttpMethod.DELETE).getStatusCode().value());
            assertEquals(200, logout(admin).getStatusCode().value());
            assertUnauthorized(patchCategory(admin, id, valid));
            assertEquals(before, jdbc.queryForMap("SELECT * FROM categories WHERE id=?", Long.parseLong(id)));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code='STATUS-VALIDATION'");
        }
    }

    @Test
    void categoryStatusDatabaseLockTimeoutReturnsSafeErrorWithoutChangingRow() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        insertCategory("STATUS-DB-ERROR", "Danh mục kiểm tra lỗi ghi", "ACTIVE", "2026-01-01 08:00:00");
        long id = categoryId("STATUS-DB-ERROR");
        var before = jdbc.queryForMap("SELECT * FROM categories WHERE id=?", id);
        try (var connection = jdbc.getDataSource().getConnection()) {
            connection.setAutoCommit(false);
            try (var locker = connection.prepareStatement("SELECT id FROM categories WHERE id=? FOR UPDATE")) {
                locker.setLong(1, id);
                try (var lockedRow = locker.executeQuery()) {
                    assertTrue(lockedRow.next());
                }
                var failure = patchCategory(admin, Long.toString(id), Map.of("status", "INACTIVE"));
                assertEquals(500, failure.getStatusCode().value());
                assertEquals("SERVER_ERROR", failure.getBody().path("code").asText());
                assertEquals(before, jdbc.queryForMap("SELECT * FROM categories WHERE id=?", id));
            } finally {
                connection.rollback();
            }
            assertEquals(200, patchCategory(admin, Long.toString(id), Map.of("status", "INACTIVE")).getStatusCode().value());
        } finally {
            jdbc.update("DELETE FROM categories WHERE id=?", id);
        }
    }

    @Test
    void categoryStatusSerializesConcurrentPatchesAndPreservesConcurrentDetails() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            insertCategory("STATUS-RACE", "Danh mục đồng thời", "ACTIVE", "2026-01-01 08:00:00");
            String id = Long.toString(categoryId("STATUS-RACE"));
            var deactivate = Map.of("status", "INACTIVE");
            var first = CompletableFuture.supplyAsync(() -> patchCategory(admin, id, deactivate));
            var second = CompletableFuture.supplyAsync(() -> patchCategory(admin, id, deactivate));
            var saved = first.get(15, TimeUnit.SECONDS);
            assertEquals(200, saved.getStatusCode().value());
            var repeated = second.get(15, TimeUnit.SECONDS);
            assertEquals(200, repeated.getStatusCode().value());
            assertEquals(saved.getBody(), repeated.getBody());
            var activate = CompletableFuture.supplyAsync(() -> patchCategory(admin, id, Map.of("status", "ACTIVE")));
            var edit = CompletableFuture.supplyAsync(() -> putCategory(admin, id,
                    Map.of("name", "Tên sau khi sửa", "description", "Mô tả sau khi sửa")));
            assertEquals(200, activate.get(15, TimeUnit.SECONDS).getStatusCode().value());
            assertEquals(200, edit.get(15, TimeUnit.SECONDS).getStatusCode().value());
            var row = categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content").get(0);
            assertEquals("ACTIVE", row.path("status").asText());
            assertEquals("Tên sau khi sửa", row.path("name").asText());
            assertEquals("Mô tả sau khi sửa", row.path("description").asText());
            var disableAgain = CompletableFuture.supplyAsync(() -> patchCategory(admin, id, deactivate));
            var enableAgain = CompletableFuture.supplyAsync(() -> patchCategory(admin, id, Map.of("status", "ACTIVE")));
            var disabled = disableAgain.get(15, TimeUnit.SECONDS);
            var enabled = enableAgain.get(15, TimeUnit.SECONDS);
            assertEquals(200, disabled.getStatusCode().value());
            assertEquals(200, enabled.getStatusCode().value());
            var disabledAt = java.time.LocalDateTime.parse(disabled.getBody().path("updatedAt").asText());
            var enabledAt = java.time.LocalDateTime.parse(enabled.getBody().path("updatedAt").asText());
            var latest = disabledAt.isAfter(enabledAt) ? disabled.getBody() : enabled.getBody();
            assertEquals(latest, categories(admin, CATEGORIES, HttpMethod.GET).getBody().path("content").get(0));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code='STATUS-RACE'");
        }
    }

    private ResponseEntity<JsonNode> patchCategory(String token, String id, Object payload) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(CATEGORIES + "/" + id + "/status", HttpMethod.PATCH,
                new HttpEntity<>(payload, headers), JsonNode.class);
    }

    private long categoryId(String code) {
        return jdbc.queryForObject("SELECT id FROM categories WHERE code=?", Long.class, code);
    }

    private ResponseEntity<JsonNode> putCategory(String token, String id, Object payload) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(CATEGORIES + "/" + id, HttpMethod.PUT, new HttpEntity<>(payload, headers), JsonNode.class);
    }

    private ResponseEntity<JsonNode> postCategory(String token, Object payload) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(CATEGORIES, HttpMethod.POST, new HttpEntity<>(payload, headers), JsonNode.class);
    }

    @Test
    void mysqlEnforcesCategoryIdentityAndExactStatus() {
        String at = "2026-01-01 08:00:00.000000";
        try {
            insertCategory("CAT-DB-BASE", "Đồ uống", "ACTIVE", at);
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> insertCategory("cat-db-base", "Khác tên", "ACTIVE", at));
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> insertCategory("CAT-DB-NAME", "ĐO UONG", "ACTIVE", at));
            for (String invalid : List.of("active", "OTHER")) {
                var failure = assertThrows(org.springframework.dao.DataAccessException.class,
                        () -> insertCategory("CAT-DB-STATUS", "Tên hợp lệ", invalid, at));
                var sql = assertInstanceOf(java.sql.SQLException.class, failure.getMostSpecificCause());
                assertEquals(3819, sql.getErrorCode());
                assertTrue(sql.getMessage().contains("ck_categories_status"));
            }
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('CAT-DB-BASE','CAT-DB-NAME','CAT-DB-STATUS')");
        }
    }

    @Test
    void categoriesRejectMissingAndRevokedSessions() {
        assertUnauthorized(categories(null, CATEGORIES, HttpMethod.GET));
        String staff = loginToken(STAFF, "STAFF");
        assertEquals(200, logout(staff).getStatusCode().value());
        assertUnauthorized(categories(staff, CATEGORIES, HttpMethod.GET));
        String fresh = loginToken(STAFF, "STAFF");
        jdbc.update("UPDATE users SET status='LOCKED' WHERE email=?", STAFF);
        try {
            assertUnauthorized(categories(fresh, CATEGORIES, HttpMethod.GET));
        } finally {
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", STAFF);
        }
    }

    @Autowired jakarta.persistence.EntityManagerFactory entityManagers;

    @Test
    void productsEnforceVisibilityStableOrderAndFetchCategoryInOneQuery() {
        String path = "/api/v1/products";
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        assertUnauthorized(categories(null, path, HttpMethod.GET));
        var empty = categories(admin, path, HttpMethod.GET);
        assertEquals(200, empty.getStatusCode().value());
        assertTrue(empty.getBody().path("content").isArray() && empty.getBody().path("content").isEmpty());
        var statistics = entityManagers.unwrap(org.hibernate.SessionFactory.class).getStatistics();
        try {
            insertCategory("PROD-IT-C1", "Đồ uống", "ACTIVE", "2026-01-01 08:00:00");
            insertCategory("PROD-IT-C2", "Thực phẩm", "INACTIVE", "2026-01-01 08:00:00");
            long first = categoryId("PROD-IT-C1"), second = categoryId("PROD-IT-C2");
            insertProduct("PROD-IT-OLD", first, "INACTIVE", "12.34", "2026-01-01 08:00:00");
            assertTrue(categories(staff, path, HttpMethod.GET).getBody().path("content").isEmpty());
            insertProduct("PROD-IT-TIE1", first, "ACTIVE", "12.34", "2026-01-02 08:00:00");
            insertProduct("PROD-IT-TIE2", second, "ACTIVE", "12.34", "2026-01-02 08:00:00");
            var before = jdbc.queryForList("SELECT * FROM products ORDER BY id");
            statistics.setStatisticsEnabled(true);
            statistics.clear();
            var all = categories(admin, path, HttpMethod.GET);
            assertEquals(200, all.getStatusCode().value());
            var rows = all.getBody().path("content");
            assertEquals(List.of("PROD-IT-TIE2", "PROD-IT-TIE1", "PROD-IT-OLD"), categoryCodes(rows));
            assertEquals("Thực phẩm", rows.get(0).path("categoryName").asText());
            assertEquals(second, rows.get(0).path("categoryId").asLong());
            assertEquals("Nước suối", rows.get(0).path("name").asText());
            assertEquals(0, new java.math.BigDecimal("12.34").compareTo(rows.get(0).path("purchasePrice").decimalValue()));
            assertTrue(rows.get(0).path("description").isNull());
            assertFalse(rows.get(0).has("category"));
            var productQueries = Arrays.stream(statistics.getQueries())
                    .filter(query -> query.contains("from Product product")).toList();
            assertEquals(1, productQueries.size());
            assertEquals(1, statistics.getQueryStatistics(productQueries.get(0)).getExecutionCount());
            assertEquals(0, statistics.getEntityStatistics("org.example.stockflow.category.Category").getFetchCount());
            var filtered = categories(staff, path + "?role=ADMIN", HttpMethod.GET);
            assertEquals(200, filtered.getStatusCode().value());
            assertEquals(List.of("PROD-IT-TIE2", "PROD-IT-TIE1"), categoryCodes(filtered.getBody().path("content")));
            assertEquals(before, jdbc.queryForList("SELECT * FROM products ORDER BY id"));
            for (String token : List.of(admin, staff)) {
                assertEquals(token.equals(admin) ? 400 : 403, categories(token, path, HttpMethod.POST).getStatusCode().value());
                for (HttpMethod method : List.of(HttpMethod.PUT, HttpMethod.PATCH, HttpMethod.DELETE)) {
                    assertEquals(403, categories(token, path, method).getStatusCode().value());
                    int expectedDetail = method == HttpMethod.PUT && token.equals(admin) ? 400 : 403;
                    assertEquals(expectedDetail, categories(token, path + "/1", method).getStatusCode().value());
                }
                assertEquals(404, categories(token, path + "/" + Long.MAX_VALUE, HttpMethod.GET).getStatusCode().value());
            }
            for (String status : List.of("LOCKED", "PENDING", "REJECTED")) {
                jdbc.update("UPDATE users SET status=? WHERE email=?", status, STAFF);
                assertUnauthorized(categories(staff, path, HttpMethod.GET));
            }
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", STAFF);
            assertEquals(200, logout(staff).getStatusCode().value());
            assertUnauthorized(categories(staff, path, HttpMethod.GET));
        } finally {
            statistics.setStatisticsEnabled(false);
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", STAFF);
            jdbc.update("DELETE FROM products WHERE code IN ('PROD-IT-OLD','PROD-IT-TIE1','PROD-IT-TIE2')");
            jdbc.update("DELETE FROM categories WHERE code IN ('PROD-IT-C1','PROD-IT-C2')");
        }
    }

    @Test
    void productSearchMatchesLiteralCodeAndNameWithinRoleAndKeepsIndependentCounts() {
        String path = "/api/v1/products";
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        var hibernate = entityManagers.unwrap(org.hibernate.SessionFactory.class).getStatistics();
        try {
            insertCategory("PROD-SEARCH-C", "Mã danh mục riêng", "INACTIVE", "2026-01-01 08:00:00");
            long category = categoryId("PROD-SEARCH-C");
            insertProduct("PROD-SEARCH_A", category, "ACTIVE", "12.34", "2026-01-02 08:00:00");
            insertProduct("PROD-SEARCHXA", category, "INACTIVE", "12.34", "2026-01-02 08:00:00");
            jdbc.update("UPDATE products SET name=?, description=? WHERE code=?", "Nước  suối 50% ! O'Reilly",
                    "Mô tả riêng", "PROD-SEARCH_A");
            jdbc.update("UPDATE products SET name=? WHERE code=?", "Nước cam Đồ", "PROD-SEARCHXA");
            var before = jdbc.queryForList("SELECT * FROM products ORDER BY id");
            hibernate.setStatisticsEnabled(true);
            hibernate.clear();
            for (String term : List.of("Nước", "nước", "NUOC", "nuoc", "  nuoc  ", "", " \t ")) {
                assertEquals(List.of("PROD-SEARCHXA", "PROD-SEARCH_A"), categoryCodes(productKeyword(admin, term).getBody().path("content")), term);
                assertEquals(List.of("PROD-SEARCH_A"), categoryCodes(productKeyword(staff, term).getBody().path("content")), term);
            }
            for (String term : List.of("PROD-SEARCH_A", "_A", "%", "!", "O'Reilly", "Nước  suối", "Nước  suối 50% ! O'Reilly")) {
                assertEquals(List.of("PROD-SEARCH_A"), categoryCodes(productKeyword(admin, term).getBody().path("content")), term);
            }
            assertEquals(List.of("PROD-SEARCHXA"), categoryCodes(productKeyword(admin, "Đồ").getBody().path("content")));
            var doMatches = jdbc.queryForList("SELECT code FROM products WHERE name LIKE '%do%'", String.class);
            assertEquals(doMatches, categoryCodes(productKeyword(admin, "do").getBody().path("content")));
            System.out.println("MySQL product collation: Nước/nước/NUOC/nuoc matched; do matches Đồ: " + !doMatches.isEmpty());
            for (String term : List.of("PROD-SEARCHXA", "Nước cam Đồ", "Mô tả riêng", "Mã danh mục riêng",
                    "Nước suối", "💧".repeat(100))) {
                var empty = productKeyword(staff, term);
                assertEquals(200, empty.getStatusCode().value(), term);
                assertTrue(empty.getBody().path("content").isEmpty(), term);
            }
            var invalid = productKeyword(admin, "💧".repeat(101));
            assertEquals(400, invalid.getStatusCode().value());
            assertEquals("INVALID_PARAMETER", invalid.getBody().path("code").asText());
            var scoped = categories(staff, path + "?keyword=PROD-SEARCH&role=ADMIN", HttpMethod.GET);
            assertEquals(List.of("PROD-SEARCH_A"), categoryCodes(scoped.getBody().path("content")));
            var adminCounts = categories(admin, path + "/statistics?keyword=missing", HttpMethod.GET);
            assertEquals(200, adminCounts.getStatusCode().value());
            assertEquals(2, adminCounts.getBody().path("total").asInt());
            assertEquals(1, adminCounts.getBody().path("active").asInt());
            assertEquals(1, adminCounts.getBody().path("inactive").asInt());
            var staffCounts = categories(staff, path + "/statistics", HttpMethod.GET);
            assertEquals(200, staffCounts.getStatusCode().value());
            assertEquals(1, staffCounts.getBody().path("total").asInt());
            assertEquals(1, staffCounts.getBody().path("active").asInt());
            assertFalse(staffCounts.getBody().has("inactive"));
            assertUnauthorized(productKeyword(null, "nước"));
            assertUnauthorized(categories(null, path + "/statistics", HttpMethod.GET));
            hibernate.clear();
            assertEquals(200, productKeyword(admin, "nước").getStatusCode().value());
            var queries = Arrays.stream(hibernate.getQueries()).filter(query -> query.contains("from Product product")).toList();
            assertEquals(1, queries.size());
            assertEquals(1, hibernate.getQueryStatistics(queries.get(0)).getExecutionCount());
            assertEquals(0, hibernate.getEntityStatistics("org.example.stockflow.category.Category").getFetchCount());
            assertEquals(0, hibernate.getEntityUpdateCount());
            assertEquals(before, jdbc.queryForList("SELECT * FROM products ORDER BY id"));
        } finally {
            hibernate.setStatisticsEnabled(false);
            jdbc.update("DELETE FROM products WHERE code IN ('PROD-SEARCH_A','PROD-SEARCHXA')");
            jdbc.update("DELETE FROM categories WHERE code='PROD-SEARCH-C'");
        }
    }

    @Test
    void productFiltersKeepRoleScopeAndProjectOnlyAllowedCategoryMetadata() {
        String path = "/api/v1/products";
        String options = path + "/filter-options/categories";
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        String timestamp = "2026-01-01 08:00:00";
        try {
            insertCategory("PROD-FILTER-A", "A - Danh mục trống", "ACTIVE", timestamp);
            insertCategory("PROD-FILTER-B", "B - Có sản phẩm ACTIVE", "INACTIVE", timestamp);
            insertCategory("PROD-FILTER-C", "C - Danh mục riêng", "INACTIVE", timestamp);
            long empty = categoryId("PROD-FILTER-A");
            long mixed = categoryId("PROD-FILTER-B");
            long hidden = categoryId("PROD-FILTER-C");
            insertProduct("PROD-FILTER-1", mixed, "ACTIVE", "10.00", timestamp);
            insertProduct("PROD-FILTER-2", mixed, "INACTIVE", "10.00", timestamp);
            insertProduct("PROD-FILTER-3", hidden, "INACTIVE", "10.00", timestamp);
            var before = jdbc.queryForList("SELECT * FROM products ORDER BY id");

            assertEquals(List.of("PROD-FILTER-2", "PROD-FILTER-1"),
                    categoryCodes(categories(admin, path + "?categoryId=" + mixed, HttpMethod.GET).getBody().path("content")));
            assertEquals(List.of("PROD-FILTER-1"), categoryCodes(categories(staff,
                    path + "?categoryId=" + mixed + "&keyword=suoi&status=ACTIVE", HttpMethod.GET).getBody().path("content")));
            assertEquals(List.of("PROD-FILTER-2"), categoryCodes(categories(admin,
                    path + "?categoryId=" + mixed + "&keyword=suoi&status=INACTIVE", HttpMethod.GET).getBody().path("content")));
            assertEquals(List.of("PROD-FILTER-3", "PROD-FILTER-2"), categoryCodes(categories(admin,
                    path + "?status=INACTIVE", HttpMethod.GET).getBody().path("content")));
            assertEquals(List.of("PROD-FILTER-1"), categoryCodes(categories(admin,
                    path + "?status=ACTIVE", HttpMethod.GET).getBody().path("content")));
            for (long id : List.of(empty, hidden, Long.MAX_VALUE)) {
                var response = categories(staff, path + "?categoryId=" + id + "&keyword=suoi&role=ADMIN", HttpMethod.GET);
                assertEquals(200, response.getStatusCode().value());
                assertTrue(response.getBody().path("content").isEmpty());
                assertEquals(403, categories(staff, path + "?categoryId=" + id + "&status=INACTIVE",
                        HttpMethod.GET).getStatusCode().value());
            }
            for (String query : List.of("categoryId=", "categoryId=0", "categoryId=-1", "categoryId=1.1",
                    "categoryId=abc", "categoryId=9223372036854775808",
                    "status=", "status=active", "status=ALL", "status=true", "status=DELETED", "status=1")) {
                var response = categories(admin, path + "?" + query, HttpMethod.GET);
                assertEquals(400, response.getStatusCode().value(), query);
                assertEquals("INVALID_PARAMETER", response.getBody().path("code").asText());
            }
            assertEquals(200, me(staff).getStatusCode().value());
            assertUnauthorized(categories(null, options, HttpMethod.GET));
            var adminOptions = categories(admin, options + "?keyword=nomatch&status=INACTIVE", HttpMethod.GET);
            assertEquals(200, adminOptions.getStatusCode().value());
            assertEquals(3, adminOptions.getBody().size());
            assertEquals(empty, adminOptions.getBody().get(0).path("id").asLong());
            assertEquals("INACTIVE", adminOptions.getBody().get(1).path("status").asText());
            var staffOptions = categories(staff, options + "?role=ADMIN", HttpMethod.GET);
            assertEquals(200, staffOptions.getStatusCode().value());
            assertEquals(2, staffOptions.getBody().size());
            assertEquals(mixed, staffOptions.getBody().get(1).path("id").asLong());
            for (var option : staffOptions.getBody()) {
                assertEquals(Set.of("id", "name"), option.properties().stream().map(Map.Entry::getKey)
                        .collect(java.util.stream.Collectors.toSet()));
            }
            var statistics = categories(staff, path + "/statistics?categoryId=" + hidden, HttpMethod.GET).getBody();
            assertEquals(1, statistics.path("active").asInt());
            assertFalse(statistics.has("inactive"));
            assertEquals(before, jdbc.queryForList("SELECT * FROM products ORDER BY id"));

            long product = jdbc.queryForObject("SELECT id FROM products WHERE code='PROD-FILTER-1'", Long.class);
            assertEquals(200, patchProduct(admin, Long.toString(product), Map.of("status", "INACTIVE")).getStatusCode().value());
            assertEquals(1, categories(staff, options, HttpMethod.GET).getBody().size());
            assertEquals(200, patchProduct(admin, Long.toString(product), Map.of("status", "ACTIVE")).getStatusCode().value());
            assertEquals(staffOptions.getBody(), categories(staff, options, HttpMethod.GET).getBody());
        } finally {
            jdbc.update("DELETE FROM products WHERE code LIKE 'PROD-FILTER-%'");
            jdbc.update("DELETE FROM categories WHERE code LIKE 'PROD-FILTER-%'");
        }
    }

    @Test
    void productPagesCountAndSortWithinRoleAndRejectInvalidQueries() {
        String path = "/api/v1/products";
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        String timestamp = "2026-01-01 08:00:00";
        try {
            insertCategory("PROD-PAGE-C", "Danh mục phân trang", "INACTIVE", timestamp);
            long category = categoryId("PROD-PAGE-C");
            for (int i = 1; i <= 13; i++) {
                String code = "PROD-PAGE-" + (i < 10 ? "0" : "") + i;
                insertProduct(code, category, i == 13 ? "INACTIVE" : "ACTIVE", String.valueOf(i % 3), timestamp);
                jdbc.update("UPDATE products SET name=?, selling_price=? WHERE code=?", "Nhóm " + i % 4, i % 5, code);
            }
            var before = jdbc.queryForList("SELECT * FROM products ORDER BY id");
            var first = categories(admin, path, HttpMethod.GET);
            assertEquals(200, first.getStatusCode().value());
            assertPage(first.getBody(), 0, 10, 13, 2, 10);
            assertTrue(first.getBody().path("first").asBoolean());
            assertFalse(first.getBody().path("last").asBoolean());
            assertEquals("PROD-PAGE-13", first.getBody().path("content").get(0).path("code").asText());
            var outOfRange = categories(admin, path + "?page=4&size=5", HttpMethod.GET);
            assertPage(outOfRange.getBody(), 4, 5, 13, 3, 0);
            assertTrue(outOfRange.getBody().path("last").asBoolean());
            var missing = categories(admin, path + "?keyword=missing&page=3", HttpMethod.GET);
            assertPage(missing.getBody(), 3, 10, 0, 0, 0);
            assertFalse(missing.getBody().path("first").asBoolean());
            assertTrue(missing.getBody().path("last").asBoolean());
            var scoped = categories(staff, path + "?keyword=PROD-PAGE&categoryId=" + category + "&size=5&page=2&role=ADMIN",
                    HttpMethod.GET);
            assertPage(scoped.getBody(), 2, 5, 12, 3, 2);
            assertTrue(scoped.getBody().path("last").asBoolean());
            assertFalse(categoryCodes(scoped.getBody().path("content")).contains("PROD-PAGE-13"));
            for (var entry : Map.of("createdAt", "created_at", "code", "code", "name", "name",
                    "purchasePrice", "purchase_price", "sellingPrice", "selling_price").entrySet()) {
                for (String direction : List.of("asc", "desc")) {
                    var actual = new java.util.ArrayList<String>();
                    for (int page = 0; page < 3; page++) {
                        var response = categories(admin, path + "?size=5&page=" + page + "&sort="
                                + entry.getKey() + "," + direction, HttpMethod.GET);
                        assertEquals(200, response.getStatusCode().value());
                        actual.addAll(categoryCodes(response.getBody().path("content")));
                    }
                    assertEquals(jdbc.queryForList("SELECT code FROM products ORDER BY " + entry.getValue() + " "
                            + direction + ", id DESC", String.class), actual);
                }
            }
            for (String query : List.of("page=", "page=-1", "page=1.1", "page=x", "page=2147483648",
                    "page=2147483647&size=100", "size=", "size=0", "size=101", "size=-1", "size=1.5",
                    "sort=", "sort=category.name,asc", "sort=id,asc", "sort=name,down",
                    "sort=name,asc,id,desc", "sort=name,asc&sort=code,desc")) {
                var response = categories(admin, path + "?" + query, HttpMethod.GET);
                assertEquals(400, response.getStatusCode().value(), query);
                assertEquals("INVALID_PARAMETER", response.getBody().path("code").asText());
            }
            String lookup = path + "/code-exists?code=";
            assertTrue(categories(admin, lookup + "PROD-PAGE-01", HttpMethod.GET).getBody().asBoolean());
            assertFalse(categories(admin, lookup + "PROD-PAGE", HttpMethod.GET).getBody().asBoolean());
            assertEquals(400, categories(admin, path + "/code-exists", HttpMethod.GET).getStatusCode().value());
            assertEquals(403, categories(staff, lookup + "PROD-PAGE-01", HttpMethod.GET).getStatusCode().value());
            assertEquals(before, jdbc.queryForList("SELECT * FROM products ORDER BY id"));
        } finally {
            jdbc.update("DELETE FROM products WHERE code LIKE 'PROD-PAGE-%'");
            jdbc.update("DELETE FROM categories WHERE code='PROD-PAGE-C'");
        }
    }

    private ResponseEntity<JsonNode> productKeyword(String token, String keyword) {
        var uri = org.springframework.web.util.UriComponentsBuilder.fromUriString(http.getRootUri() + "/api/v1/products")
                .queryParam("keyword", "{term}").encode().buildAndExpand(keyword).toUri();
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(uri, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
    }

    @Test
    void productDetailUsesSameVisibilityAndErrorForHiddenAndUnknownRows() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        insertCategory("DETAIL-PROD-CAT", "Danh mục chi tiết thử", "INACTIVE", "2026-01-01 08:00:00");
        long category = categoryId("DETAIL-PROD-CAT");
        try {
            insertProduct("DETAIL-PROD-A", category, "ACTIVE", "19.98", "2026-01-01 08:00:00");
            insertProduct("DETAIL-PROD-I", category, "INACTIVE", "9999999999999.99", "2026-01-01 08:00:00");
            String base = "/api/v1/products/";
            String active = base + jdbc.queryForObject("SELECT id FROM products WHERE code='DETAIL-PROD-A'", Long.class);
            String inactive = base + jdbc.queryForObject("SELECT id FROM products WHERE code='DETAIL-PROD-I'", Long.class);
            var before = jdbc.queryForList("SELECT * FROM products WHERE category_id=? ORDER BY id", category);
            assertUnauthorized(categories(null, active, HttpMethod.GET));
            var statistics = entityManagers.unwrap(org.hibernate.SessionFactory.class).getStatistics();
            statistics.setStatisticsEnabled(true);
            statistics.clear();
            ResponseEntity<JsonNode> adminActive;
            try {
                adminActive = categories(admin, active, HttpMethod.GET);
                var detailQueries = Arrays.stream(statistics.getQueries())
                        .filter(query -> query.contains("where product.id = :id")).toList();
                assertEquals(1, detailQueries.size());
                assertEquals(1, statistics.getQueryStatistics(detailQueries.get(0)).getExecutionCount());
                assertEquals(0, statistics.getEntityStatistics("org.example.stockflow.category.Category").getFetchCount());
            } finally {
                statistics.setStatisticsEnabled(false);
            }
            assertEquals(200, adminActive.getStatusCode().value());
            var visible = categories(staff, active, HttpMethod.GET);
            assertEquals(200, visible.getStatusCode().value());
            assertEquals(adminActive.getBody(), visible.getBody());
            assertEquals("Danh mục chi tiết thử", visible.getBody().path("categoryName").asText());
            assertEquals(category, visible.getBody().path("categoryId").asLong());
            assertTrue(visible.getBody().path("description").isNull());
            assertEquals("19.98", visible.getBody().path("purchasePrice").decimalValue().toPlainString());
            assertEquals(13, visible.getBody().size());
            assertEquals(0, visible.getBody().path("minimumStock").asInt(-1));
            var adminInactive = categories(admin, inactive, HttpMethod.GET);
            assertEquals(200, adminInactive.getStatusCode().value());
            assertEquals("INACTIVE", adminInactive.getBody().path("status").asText());
            assertEquals(new java.math.BigDecimal("9999999999999.99"), adminInactive.getBody().path("purchasePrice").decimalValue());
            var hidden = categories(staff, inactive + "?role=ADMIN", HttpMethod.GET);
            var missing = categories(staff, base + Long.MAX_VALUE, HttpMethod.GET);
            assertEquals(404, hidden.getStatusCode().value());
            assertEquals(404, missing.getStatusCode().value());
            assertEquals(hidden.getBody(), missing.getBody());
            assertEquals("PRODUCT_NOT_FOUND", hidden.getBody().path("code").asText());
            assertEquals(404, categories(admin, base + Long.MAX_VALUE, HttpMethod.GET).getStatusCode().value());
            for (String invalid : List.of("0", "-1", "abc", "1.2", "9223372036854775808")) {
                assertEquals(400, categories(admin, base + invalid, HttpMethod.GET).getStatusCode().value());
            }
            assertEquals(before, jdbc.queryForList("SELECT * FROM products WHERE category_id=? ORDER BY id", category));
            jdbc.update("UPDATE products SET status='INACTIVE',name='Tên mới' WHERE code='DETAIL-PROD-A'");
            assertEquals(404, categories(staff, active, HttpMethod.GET).getStatusCode().value());
            assertEquals("Tên mới", categories(admin, active, HttpMethod.GET).getBody().path("name").asText());
            jdbc.update("UPDATE users SET status='LOCKED' WHERE email=?", STAFF);
            assertUnauthorized(categories(staff, active, HttpMethod.GET));
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", STAFF);
            assertEquals(200, logout(staff).getStatusCode().value());
            assertUnauthorized(categories(staff, active, HttpMethod.GET));
        } finally {
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", STAFF);
            jdbc.update("DELETE FROM products WHERE category_id=?", category);
            jdbc.update("DELETE FROM categories WHERE id=?", category);
        }
    }

    @Test
    void productSchemaEnforcesForeignKeyUniqueCodePricesAndStatus() {
        try {
            insertCategory("PROD-IT-DB", "Sản phẩm kiểm thử", "ACTIVE", "2026-01-01 08:00:00");
            long category = categoryId("PROD-IT-DB");
            insertProduct("PROD-IT-DB-1", category, "ACTIVE", "12.34", "2026-01-01 08:00:00");
            insertProduct("PROD-IT-DB-2", category, "ACTIVE", "20.01", "2026-01-01 08:00:00");
            assertEquals(2, jdbc.queryForObject("SELECT COUNT(DISTINCT id) FROM products WHERE category_id=?", Integer.class, category));
            var invalid = org.springframework.dao.DataIntegrityViolationException.class;
            assertThrows(invalid, () -> insertProduct("prod-it-db-1", category, "ACTIVE", "0", "2026-01-01 08:00:00"));
            assertThrows(invalid, () -> insertProduct("PROD-IT-INVALID", Long.MAX_VALUE, "ACTIVE", "0", "2026-01-01 08:00:00"));
            assertMySqlCheck("ck_products_status", () -> insertProduct("PROD-IT-INVALID", category, "active", "0", "2026-01-01 08:00:00"));
            assertMySqlCheck("ck_products_purchase_price", () -> insertProduct("PROD-IT-INVALID", category, "ACTIVE", "-0.01", "2026-01-01 08:00:00"));
            assertMySqlCheck("ck_products_selling_price", () -> jdbc.update("UPDATE products SET selling_price=-0.01 WHERE code='PROD-IT-DB-1'"));
            assertThrows(invalid, () -> jdbc.update("DELETE FROM categories WHERE id=?", category));
        } finally {
            jdbc.update("DELETE FROM products WHERE code IN ('PROD-IT-DB-1','PROD-IT-DB-2','PROD-IT-INVALID')");
            jdbc.update("DELETE FROM categories WHERE code='PROD-IT-DB'");
        }
    }

    private static void assertMySqlCheck(String constraint, org.junit.jupiter.api.function.Executable statement) {
        var rejected = assertThrows(org.springframework.dao.DataAccessException.class, statement);
        var sql = assertInstanceOf(java.sql.SQLException.class, rejected.getMostSpecificCause());
        assertEquals(3819, sql.getErrorCode());
        assertTrue(sql.getMessage().contains(constraint));
    }

    @Test
    void productQueryFailureReturnsSafeError() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try (var connection = jdbc.getDataSource().getConnection(); var locker = connection.createStatement()) {
            locker.execute("LOCK TABLES products WRITE");
            try {
                var response = categories(admin, "/api/v1/products", HttpMethod.GET);
                assertEquals(500, response.getStatusCode().value());
                assertEquals("SERVER_ERROR", response.getBody().path("code").asText());
                assertFalse(response.getBody().has("trace"));
                var detail = categories(admin, "/api/v1/products/1", HttpMethod.GET);
                assertEquals(500, detail.getStatusCode().value());
                assertEquals(response.getBody(), detail.getBody());
                assertEquals(response.getBody(), productKeyword(admin, "Nước").getBody());
            } finally {
                locker.execute("UNLOCK TABLES");
            }
        }
        assertEquals(200, categories(admin, "/api/v1/products", HttpMethod.GET).getStatusCode().value());
    }

    @Test
    void createsProductAndValidatesRoleCategoryFieldsAndDecimalBoundary() {
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        insertCategory("CREATE-PROD-IT", "Danh mục mới kiểm thử", "ACTIVE", "2026-01-01 00:00:00");
        long id = categoryId("CREATE-PROD-IT");
        var draft = Map.<String, Object>of("code", "  create-prod-it-1  ", "name", "  Nước tiếng Việt  ",
                "categoryId", id, "unit", "  Chai  ", "purchasePrice", "9999999999999.99",
                "sellingPrice", 0, "description", "  ");
        try {
            assertUnauthorized(postProduct(null, draft));
            assertEquals(403, postProduct(staff, draft).getStatusCode().value());
            var saved = postProduct(admin, draft);
            assertEquals(201, saved.getStatusCode().value());
            assertEquals("CREATE-PROD-IT-1", saved.getBody().path("code").asText());
            assertEquals("Nước tiếng Việt", saved.getBody().path("name").asText());
            assertEquals("Chai", saved.getBody().path("unit").asText());
            assertEquals(id, saved.getBody().path("categoryId").asLong());
            assertEquals("ACTIVE", saved.getBody().path("status").asText());
            assertTrue(saved.getBody().path("description").isNull());
            assertEquals(saved.getBody().path("createdAt"), saved.getBody().path("updatedAt"));
            assertEquals(new java.math.BigDecimal("9999999999999.99"), jdbc.queryForObject(
                    "SELECT purchase_price FROM products WHERE code='CREATE-PROD-IT-1'", java.math.BigDecimal.class));
            assertEquals("PRODUCT_CODE_ALREADY_EXISTS", postProduct(admin, draft).getBody().path("code").asText());
            jdbc.update("UPDATE products SET status='INACTIVE' WHERE code='CREATE-PROD-IT-1'");
            assertEquals(409, postProduct(admin, draft).getStatusCode().value());
            var next = new HashMap<>(draft);
            next.put("code", "CREATE-PROD-IT-2");
            assertEquals(201, postProduct(admin, next).getStatusCode().value());
            next.put("code", "CREATE-PROD-IT-BAD");
            for (var invalid : List.of(
                    Map.<String, Object>of("code", " "), Map.<String, Object>of("code", "A".repeat(31)),
                    Map.<String, Object>of("code", "A B"), Map.<String, Object>of("name", " "),
                    Map.<String, Object>of("name", "Ộ".repeat(151)), Map.<String, Object>of("unit", " "),
                    Map.<String, Object>of("unit", "Ộ".repeat(31)), Map.<String, Object>of("categoryId", 0),
                    Map.<String, Object>of("categoryId", "1"), Map.<String, Object>of("categoryId", 1.1),
                    Map.<String, Object>of("description", "ộ".repeat(501)), Map.<String, Object>of("sellingPrice", "-0.01"))) {
                var bad = new HashMap<>(next);
                bad.putAll(invalid);
                assertEquals(400, postProduct(admin, bad).getStatusCode().value(), invalid.keySet().toString());
            }
            for (String missingField : List.of("categoryId", "purchasePrice", "sellingPrice")) {
                var bad = new HashMap<>(next);
                bad.remove(missingField);
                assertEquals(400, postProduct(admin, bad).getStatusCode().value());
            }
            for (Object invalid : List.of("10000000000000", "3.001", "-0.01", "abc", true)) {
                var bad = new HashMap<>(next);
                bad.put("purchasePrice", invalid);
                assertEquals(400, postProduct(admin, bad).getStatusCode().value());
            }
            for (String systemField : List.of("id", "status", "categoryName", "createdAt", "updatedAt")) {
                var bad = new HashMap<>(next);
                bad.put(systemField, "not allowed");
                assertEquals(400, postProduct(admin, bad).getStatusCode().value());
            }
            next.put("categoryId", Long.MAX_VALUE);
            assertEquals(404, postProduct(admin, next).getStatusCode().value());
            next.put("categoryId", id);
            jdbc.update("UPDATE categories SET status='INACTIVE' WHERE id=?", id);
            var inactive = postProduct(admin, next);
            assertEquals(409, inactive.getStatusCode().value());
            assertEquals("CATEGORY_INACTIVE", inactive.getBody().path("code").asText());
            assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM products WHERE category_id=?", Integer.class, id));
            assertEquals(200, logout(admin).getStatusCode().value());
            assertUnauthorized(postProduct(admin, draft));
        } finally {
            jdbc.update("DELETE FROM products WHERE category_id=?", id);
            jdbc.update("DELETE FROM categories WHERE id=?", id);
        }
    }

    @Test
    void concurrentProductCreatesAllowOnlyOneCode() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        insertCategory("CREATE-PROD-RACE-A", "Danh mục cạnh tranh A", "ACTIVE", "2026-01-01 00:00:00");
        insertCategory("CREATE-PROD-RACE-B", "Danh mục cạnh tranh B", "ACTIVE", "2026-01-01 00:00:00");
        long a = categoryId("CREATE-PROD-RACE-A"), b = categoryId("CREATE-PROD-RACE-B");
        try {
            var left = CompletableFuture.supplyAsync(() -> postProduct(admin, productRaceDraft(a)));
            var right = CompletableFuture.supplyAsync(() -> postProduct(admin, productRaceDraft(b)));
            assertEquals(Set.of(201, 409), Set.of(left.get(15, TimeUnit.SECONDS).getStatusCode().value(),
                    right.get(15, TimeUnit.SECONDS).getStatusCode().value()));
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM products WHERE code='CREATE-PROD-RACE'", Integer.class));
        } finally {
            jdbc.update("DELETE FROM products WHERE code='CREATE-PROD-RACE'");
            jdbc.update("DELETE FROM categories WHERE id IN (?,?)", a, b);
        }
    }

    @Test
    void productCreationObservesCategoryStatusAfterConcurrentCommit() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        insertCategory("CREATE-PROD-LOCK", "Danh mục khóa thử", "ACTIVE", "2026-01-01 00:00:00");
        long id = categoryId("CREATE-PROD-LOCK");
        try (var connection = jdbc.getDataSource().getConnection();
             var update = connection.prepareStatement("UPDATE categories SET status='INACTIVE' WHERE id=?")) {
            connection.setAutoCommit(false);
            update.setLong(1, id);
            update.executeUpdate();
            var create = CompletableFuture.supplyAsync(() -> postProduct(admin, productRaceDraft(id)));
            assertThrows(java.util.concurrent.TimeoutException.class, () -> create.get(300, TimeUnit.MILLISECONDS));
            connection.commit();
            assertEquals("CATEGORY_INACTIVE", create.get(10, TimeUnit.SECONDS).getBody().path("code").asText());
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM products WHERE category_id=?", Integer.class, id));

            update.executeUpdate();
            try {
                var timedOut = postProduct(admin, productRaceDraft(id));
                assertEquals(500, timedOut.getStatusCode().value());
                assertEquals("SERVER_ERROR", timedOut.getBody().path("code").asText());
            } finally {
                connection.rollback();
            }
            assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM products WHERE category_id=?", Integer.class, id));
        } finally {
            jdbc.update("DELETE FROM products WHERE category_id=?", id);
            jdbc.update("DELETE FROM categories WHERE id=?", id);
        }
    }

    @Test
    void updatesProductWithoutChangingIdentityAndKeepsAnInactiveCurrentCategory() {
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        String old = "UPDATE-PROD-OLD", active = "UPDATE-PROD-ACTIVE", inactive = "UPDATE-PROD-INACTIVE";
        try {
            insertCategory(old, "Danh mục hiện tại", "INACTIVE", "2026-01-01 00:00:00");
            insertCategory(active, "Danh mục đích", "ACTIVE", "2026-01-01 00:00:00");
            insertCategory(inactive, "Danh mục ngừng khác", "INACTIVE", "2026-01-01 00:00:00");
            long originalCategory = categoryId(old), target = categoryId(active), disabled = categoryId(inactive);
            insertProduct("UPDATE-PROD-IT", originalCategory, "INACTIVE", "12.34", "2026-01-01 08:00:00");
            String id = Long.toString(jdbc.queryForObject("SELECT id FROM products WHERE code='UPDATE-PROD-IT'", Long.class));
            String url = "/api/v1/products/" + id;
            var original = categories(admin, url, HttpMethod.GET).getBody();
            var options = categories(admin, url + "?includeCategoryStatus=true", HttpMethod.GET).getBody();
            assertEquals("INACTIVE", options.path("categoryStatus").asText());
            assertFalse(original.has("categoryStatus"));
            var noOp = new HashMap<>(productUpdateDraft(originalCategory, "  Nước suối  "));
            noOp.put("description", " ");
            noOp.put("sellingPrice", "5.00");
            var statistics = entityManagers.unwrap(org.hibernate.SessionFactory.class).getStatistics();
            statistics.setStatisticsEnabled(true);
            statistics.clear();
            try {
                assertEquals(original, putProduct(admin, id, noOp).getBody());
                assertEquals(0, statistics.getEntityStatistics("org.example.stockflow.product.Product").getUpdateCount());
            } finally {
                statistics.setStatisticsEnabled(false);
            }
            var draft = productUpdateDraft(originalCategory, "  Sản phẩm đã sửa  ");
            assertUnauthorized(putProduct(null, id, draft));
            assertEquals(403, putProduct(staff, id + "?role=ADMIN", draft).getStatusCode().value());
            assertEquals(200, me(staff).getStatusCode().value());
            var saved = putProduct(admin, id, draft);
            assertEquals(200, saved.getStatusCode().value());
            for (String field : List.of("id", "code", "createdAt", "status", "categoryId")) {
                assertEquals(original.get(field), saved.getBody().get(field));
            }
            assertEquals("Sản phẩm đã sửa", saved.getBody().path("name").asText());
            assertNotEquals(original.get("updatedAt"), saved.getBody().get("updatedAt"));
            assertEquals("CATEGORY_INACTIVE", putProduct(admin, id, productUpdateDraft(disabled, "Sai đích"))
                    .getBody().path("code").asText());
            assertEquals("CATEGORY_NOT_FOUND", putProduct(admin, id, productUpdateDraft(Long.MAX_VALUE, "Sai đích"))
                    .getBody().path("code").asText());
            assertEquals("PRODUCT_NOT_FOUND", putProduct(admin, Long.toString(Long.MAX_VALUE), draft).getBody().path("code").asText());
            for (String invalid : List.of("0", "-1", "abc", "9223372036854775808")) {
                assertEquals(400, putProduct(admin, invalid, draft).getStatusCode().value());
            }
            for (String field : List.of("code", "status", "createdAt", "updatedAt", "id", "currentStock")) {
                var invalid = new HashMap<>(draft);
                invalid.put(field, "ignored");
                assertEquals(400, putProduct(admin, id, invalid).getStatusCode().value());
            }
            var invalid = new HashMap<>(draft);
            invalid.put("purchasePrice", "1.234");
            assertEquals(400, putProduct(admin, id, invalid).getStatusCode().value());
            for (var badValue : List.of(
                    Map.<String, Object>of("name", " "), Map.<String, Object>of("name", "ệ".repeat(151)),
                    Map.<String, Object>of("unit", " "), Map.<String, Object>of("unit", "ộ".repeat(31)),
                    Map.<String, Object>of("purchasePrice", "-0.01"), Map.<String, Object>of("sellingPrice", "-1"),
                    Map.<String, Object>of("sellingPrice", "10000000000000"), Map.<String, Object>of("description", "ớ".repeat(501)),
                    Map.<String, Object>of("purchasePrice", true))) {
                var bad = new HashMap<>(draft);
                bad.putAll(badValue);
                assertEquals(400, putProduct(admin, id, bad).getStatusCode().value(), badValue.keySet().toString());
            }
            var missingCategory = new HashMap<>(draft);
            missingCategory.remove("categoryId");
            assertEquals(400, putProduct(admin, id, missingCategory).getStatusCode().value());
            assertEquals(saved.getBody(), categories(admin, url, HttpMethod.GET).getBody());
            insertProduct("UPDATE-PROD-OTHER", target, "ACTIVE", "1.23", "2026-01-02 08:00:00");
            var moveDraft = new HashMap<>(productUpdateDraft(target, "Nước suối"));
            moveDraft.put("sellingPrice", "0");
            moveDraft.put("description", null);
            var moved = putProduct(admin, id, moveDraft);
            assertEquals(200, moved.getStatusCode().value());
            assertEquals(target, moved.getBody().path("categoryId").asLong());
            assertEquals("INACTIVE", moved.getBody().path("status").asText());
            assertEquals("Nước suối", moved.getBody().path("name").asText());
            assertEquals(0, moved.getBody().path("sellingPrice").asInt());
            assertTrue(moved.getBody().path("description").isNull());
            assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM products WHERE code='UPDATE-PROD-IT'", Integer.class));
            assertEquals(List.of("UPDATE-PROD-OTHER", "UPDATE-PROD-IT"),
                    categoryCodes(categories(admin, "/api/v1/products", HttpMethod.GET).getBody().path("content")));
            assertEquals(200, logout(admin).getStatusCode().value());
            assertUnauthorized(putProduct(admin, id, draft));
        } finally {
            jdbc.update("DELETE FROM products WHERE code IN ('UPDATE-PROD-IT','UPDATE-PROD-OTHER')");
            jdbc.update("DELETE FROM categories WHERE code IN (?,?,?)", old, active, inactive);
        }
    }

    @Test
    void productUpdateWaitsForTheTargetCategoryAndSerializesConcurrentWrites() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            insertCategory("UPDATE-RACE-OLD", "Danh mục khóa gốc", "ACTIVE", "2026-01-01 00:00:00");
            insertCategory("UPDATE-RACE-NEXT", "Danh mục khóa đích", "ACTIVE", "2026-01-01 00:00:00");
            long original = categoryId("UPDATE-RACE-OLD"), target = categoryId("UPDATE-RACE-NEXT");
            insertProduct("UPDATE-RACE-PROD", original, "ACTIVE", "12.34", "2026-01-01 08:00:00");
            String id = Long.toString(jdbc.queryForObject("SELECT id FROM products WHERE code='UPDATE-RACE-PROD'", Long.class));
            try (var connection = jdbc.getDataSource().getConnection();
                 var update = connection.prepareStatement("UPDATE categories SET status='INACTIVE' WHERE id=?")) {
                connection.setAutoCommit(false);
                update.setLong(1, target);
                update.executeUpdate();
                var moving = CompletableFuture.supplyAsync(() -> putProduct(admin, id, productUpdateDraft(target, "Không được ghi")));
                assertThrows(java.util.concurrent.TimeoutException.class, () -> moving.get(300, TimeUnit.MILLISECONDS));
                connection.commit();
                var rejected = moving.get(10, TimeUnit.SECONDS);
                assertEquals(409, rejected.getStatusCode().value());
                assertEquals("CATEGORY_INACTIVE", rejected.getBody().path("code").asText());
            }
            assertEquals("Nước suối", jdbc.queryForObject("SELECT name FROM products WHERE code='UPDATE-RACE-PROD'", String.class));
            var first = CompletableFuture.supplyAsync(() -> putProduct(admin, id, productUpdateDraft(original, "Bản thứ nhất")));
            var second = CompletableFuture.supplyAsync(() -> putProduct(admin, id, productUpdateDraft(original, "Bản thứ hai")));
            var replies = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
            replies.forEach(response -> assertEquals(200, response.getStatusCode().value()));
            var latest = replies.stream().map(ResponseEntity::getBody)
                    .max(Comparator.comparing(row -> java.time.LocalDateTime.parse(row.path("updatedAt").asText()))).orElseThrow();
            assertEquals(latest, categories(admin, "/api/v1/products/" + id, HttpMethod.GET).getBody());
            String staff = loginToken(STAFF, "STAFF");
            assertEquals(latest, categories(staff, "/api/v1/products/" + id, HttpMethod.GET).getBody());
            try (var connection = jdbc.getDataSource().getConnection();
                 var lock = connection.prepareStatement("SELECT id FROM products WHERE id=? FOR UPDATE")) {
                connection.setAutoCommit(false);
                lock.setLong(1, Long.parseLong(id));
                try (var row = lock.executeQuery()) {
                    assertTrue(row.next());
                }
                try {
                    var timedOut = putProduct(admin, id, productUpdateDraft(original, "Không được lưu khi timeout"));
                    assertEquals(500, timedOut.getStatusCode().value());
                    assertEquals("SERVER_ERROR", timedOut.getBody().path("code").asText());
                } finally {
                    connection.rollback();
                }
            }
            assertEquals(latest, categories(admin, "/api/v1/products/" + id, HttpMethod.GET).getBody());
        } finally {
            jdbc.update("DELETE FROM products WHERE code='UPDATE-RACE-PROD'");
            jdbc.update("DELETE FROM categories WHERE code IN ('UPDATE-RACE-OLD','UPDATE-RACE-NEXT')");
        }
    }

    @Test
    void productStatusLifecycleKeepsIdentityOrderingAndReservedCode() {
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("PROD-STATUS-OFF", "Danh mục ngừng sử dụng", "INACTIVE", "2026-01-01 08:00:00");
            long category = categoryId("PROD-STATUS-OFF");
            insertProduct("PROD-STATUS-LIFE", category, "ACTIVE", "12.34", "2026-01-01 08:00:00");
            insertProduct("PROD-STATUS-OTHER", category, "ACTIVE", "12.34", "2026-01-02 08:00:00");
            jdbc.update("UPDATE products SET description='Mô tả giữ nguyên' WHERE code='PROD-STATUS-LIFE'");
            String id = productIdForTest("PROD-STATUS-LIFE");
            String url = "/api/v1/products/" + id;
            var initial = categories(admin, url, HttpMethod.GET).getBody();
            var active = Map.of("status", "ACTIVE");
            var inactive = Map.of("status", "INACTIVE");
            var statistics = entityManagers.unwrap(org.hibernate.SessionFactory.class).getStatistics();
            statistics.setStatisticsEnabled(true);
            statistics.clear();
            try {
                assertEquals(initial, patchProduct(admin, id, active).getBody());
                assertEquals(0, statistics.getEntityStatistics("org.example.stockflow.product.Product").getUpdateCount());
                var response = patchProduct(admin, id, inactive);
                assertEquals(200, response.getStatusCode().value());
                var stopped = response.getBody();
                for (String field : List.of("id", "code", "name", "categoryId", "categoryName", "unit",
                        "purchasePrice", "sellingPrice", "description", "createdAt")) {
                    assertEquals(initial.get(field), stopped.get(field));
                }
                assertNotEquals(initial.get("updatedAt"), stopped.get("updatedAt"));
                assertEquals("INACTIVE", stopped.path("status").asText());
                assertEquals(stopped, patchProduct(admin, id, inactive).getBody());
                assertEquals(1, statistics.getEntityStatistics("org.example.stockflow.product.Product").getUpdateCount());
                assertEquals(stopped, categories(admin, url, HttpMethod.GET).getBody());
                assertEquals(404, categories(staff, url, HttpMethod.GET).getStatusCode().value());
                assertEquals(List.of("PROD-STATUS-OTHER"), categoryCodes(categories(staff, "/api/v1/products", HttpMethod.GET).getBody().path("content")));
                var duplicate = new HashMap<>(productRaceDraft(category));
                duplicate.put("code", "PROD-STATUS-LIFE");
                var rejected = postProduct(admin, duplicate);
                assertEquals(409, rejected.getStatusCode().value());
                assertEquals("PRODUCT_CODE_ALREADY_EXISTS", rejected.getBody().path("code").asText());
                var resumed = patchProduct(admin, id, active);
                assertEquals(200, resumed.getStatusCode().value());
                assertEquals("ACTIVE", resumed.getBody().path("status").asText());
                assertNotEquals(stopped.get("updatedAt"), resumed.getBody().get("updatedAt"));
                assertEquals(resumed.getBody(), categories(staff, url, HttpMethod.GET).getBody());
                var ordering = List.of("PROD-STATUS-OTHER", "PROD-STATUS-LIFE");
                assertEquals(ordering, categoryCodes(categories(admin, "/api/v1/products", HttpMethod.GET).getBody().path("content")));
                assertEquals(ordering, categoryCodes(categories(staff, "/api/v1/products", HttpMethod.GET).getBody().path("content")));
                assertEquals("INACTIVE", jdbc.queryForObject("SELECT status FROM categories WHERE id=?", String.class, category));
                assertEquals(2, jdbc.queryForObject("SELECT COUNT(*) FROM products WHERE category_id=?", Integer.class, category));
            } finally {
                statistics.setStatisticsEnabled(false);
            }
        } finally {
            jdbc.update("DELETE FROM products WHERE code IN ('PROD-STATUS-LIFE','PROD-STATUS-OTHER')");
            jdbc.update("DELETE FROM categories WHERE code='PROD-STATUS-OFF'");
        }
    }

    @Test
    void productStatusRejectsInvalidPayloadIdsAndUnauthorizedSessions() {
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("PROD-STATUS-VAL", "Danh mục kiểm tra trạng thái", "ACTIVE", "2026-01-01 08:00:00");
            insertProduct("PROD-STATUS-VAL", categoryId("PROD-STATUS-VAL"), "ACTIVE", "0", "2026-01-01 08:00:00");
            String id = productIdForTest("PROD-STATUS-VAL");
            var target = Map.of("status", "INACTIVE");
            var before = jdbc.queryForMap("SELECT * FROM products WHERE code='PROD-STATUS-VAL'");
            assertUnauthorized(patchProduct(null, id, target));
            assertEquals(403, patchProduct(staff, id, target, "?role=ADMIN").getStatusCode().value());
            assertEquals(200, me(staff).getStatusCode().value());
            String url = "/api/v1/products/" + id;
            assertEquals(403, categories(admin, url, HttpMethod.DELETE).getStatusCode().value());
            assertEquals(403, categories(staff, url, HttpMethod.DELETE).getStatusCode().value());
            for (String invalid : List.of("0", "-1", "abc", "1.2", "9223372036854775808")) {
                assertEquals(400, patchProduct(admin, invalid, target).getStatusCode().value());
            }
            var notFound = patchProduct(admin, Long.toString(Long.MAX_VALUE), target);
            assertEquals(404, notFound.getStatusCode().value());
            assertEquals("PRODUCT_NOT_FOUND", notFound.getBody().path("code").asText());
            assertEquals(400, patchProduct(admin, id, Map.of()).getStatusCode().value());
            var nullStatus = new HashMap<String, Object>();
            nullStatus.put("status", null);
            assertEquals(400, patchProduct(admin, id, nullStatus).getStatusCode().value());
            for (Object invalid : List.of("", "inactive", " ACTIVE ", "DELETED", 1, true, Map.of(), List.of("ACTIVE"))) {
                assertEquals(400, patchProduct(admin, id, Map.of("status", invalid)).getStatusCode().value());
            }
            for (String field : List.of("code", "name", "purchasePrice", "sellingPrice", "categoryId",
                    "createdAt", "updatedAt", "currentStock", "minimumStock", "id")) {
                assertEquals(400, patchProduct(admin, id, Map.of("status", "INACTIVE", field, 1)).getStatusCode().value());
            }
            jdbc.update("UPDATE users SET status='LOCKED' WHERE email=?", ADMIN);
            assertUnauthorized(patchProduct(admin, id, target));
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", ADMIN);
            assertEquals(200, logout(admin).getStatusCode().value());
            assertUnauthorized(patchProduct(admin, id, target));
            assertEquals(before, jdbc.queryForMap("SELECT * FROM products WHERE code='PROD-STATUS-VAL'"));
        } finally {
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", ADMIN);
            jdbc.update("DELETE FROM products WHERE code='PROD-STATUS-VAL'");
            jdbc.update("DELETE FROM categories WHERE code='PROD-STATUS-VAL'");
        }
    }

    @Test
    void concurrentProductStatusAndDetailsUseSameLockAndTimeoutKeepsRow() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try {
            insertCategory("PROD-STATUS-RACE", "Danh mục kiểm tra cạnh tranh trạng thái", "ACTIVE", "2026-01-01 08:00:00");
            long category = categoryId("PROD-STATUS-RACE");
            insertProduct("PROD-STATUS-RACE", category, "ACTIVE", "12.34", "2026-01-01 08:00:00");
            String id = productIdForTest("PROD-STATUS-RACE");
            var active = Map.of("status", "ACTIVE");
            var inactive = Map.of("status", "INACTIVE");
            var sameFirst = CompletableFuture.supplyAsync(() -> patchProduct(admin, id, inactive));
            var sameSecond = CompletableFuture.supplyAsync(() -> patchProduct(admin, id, inactive));
            var stopped = sameFirst.get(10, TimeUnit.SECONDS);
            var repeated = sameSecond.get(10, TimeUnit.SECONDS);
            assertEquals(200, stopped.getStatusCode().value());
            assertEquals(200, repeated.getStatusCode().value());
            assertEquals(stopped.getBody(), repeated.getBody());
            var activate = CompletableFuture.supplyAsync(() -> patchProduct(admin, id, active));
            var edit = CompletableFuture.supplyAsync(() -> putProduct(admin, id, productUpdateDraft(category, "Tên sửa cùng PATCH")));
            assertEquals(200, activate.get(10, TimeUnit.SECONDS).getStatusCode().value());
            assertEquals(200, edit.get(10, TimeUnit.SECONDS).getStatusCode().value());
            var row = categories(admin, "/api/v1/products/" + id, HttpMethod.GET).getBody();
            assertEquals("ACTIVE", row.path("status").asText());
            assertEquals("Tên sửa cùng PATCH", row.path("name").asText());
            var off = CompletableFuture.supplyAsync(() -> patchProduct(admin, id, inactive));
            var on = CompletableFuture.supplyAsync(() -> patchProduct(admin, id, active));
            var replies = List.of(off.get(10, TimeUnit.SECONDS), on.get(10, TimeUnit.SECONDS));
            replies.forEach(response -> assertEquals(200, response.getStatusCode().value()));
            var latest = replies.stream().map(ResponseEntity::getBody)
                    .max(Comparator.comparing(body -> java.time.LocalDateTime.parse(body.path("updatedAt").asText())))
                    .orElseThrow();
            assertEquals(latest, categories(admin, "/api/v1/products/" + id, HttpMethod.GET).getBody());
            var before = jdbc.queryForMap("SELECT * FROM products WHERE code='PROD-STATUS-RACE'");
            try (var connection = jdbc.getDataSource().getConnection();
                 var lock = connection.prepareStatement("SELECT id FROM products WHERE id=? FOR UPDATE")) {
                connection.setAutoCommit(false);
                lock.setLong(1, Long.parseLong(id));
                try (var lockedRow = lock.executeQuery()) { assertTrue(lockedRow.next()); }
                try {
                    var failure = patchProduct(admin, id, Map.of("status",
                            latest.path("status").asText().equals("ACTIVE") ? "INACTIVE" : "ACTIVE"));
                    assertEquals(500, failure.getStatusCode().value());
                    assertEquals("SERVER_ERROR", failure.getBody().path("code").asText());
                } finally {
                    connection.rollback();
                }
            }
            assertEquals(before, jdbc.queryForMap("SELECT * FROM products WHERE code='PROD-STATUS-RACE'"));
        } finally {
            jdbc.update("DELETE FROM products WHERE code='PROD-STATUS-RACE'");
            jdbc.update("DELETE FROM categories WHERE code='PROD-STATUS-RACE'");
        }
    }

    private String productIdForTest(String code) {
        return Long.toString(jdbc.queryForObject("SELECT id FROM products WHERE code=?", Long.class, code));
    }

    private ResponseEntity<JsonNode> patchProduct(String token, String id, Map<String, ?> request) {
        return patchProduct(token, id, request, "");
    }

    private ResponseEntity<JsonNode> patchProduct(String token, String id, Map<String, ?> request, String query) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/products/" + id + "/status" + query, HttpMethod.PATCH,
                new HttpEntity<>(request, headers), JsonNode.class);
    }

    @Test
    void minimumStockUsesStrictIntegersPreservesOmittedValuesAndSharesProductLock() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN"), staff = loginToken(STAFF, "STAFF");
        String path = "/api/v1/products";
        try {
            insertCategory("MIN-IT-C", "Ngưỡng tồn QA", "ACTIVE", "2026-01-01 00:00:00");
            long category = categoryId("MIN-IT-C");
            var draft = new HashMap<>(productRaceDraft(category));
            draft.put("code", "MIN-IT-A");
            var created = postProduct(admin, draft);
            assertEquals(201, created.getStatusCode().value());
            assertEquals(0, created.getBody().path("minimumStock").asInt(-1));
            draft.put("code", "MIN-IT-B");
            draft.put("minimumStock", 12);
            var positive = postProduct(admin, draft);
            assertEquals(201, positive.getStatusCode().value());
            assertEquals(12, positive.getBody().path("minimumStock").asInt(-1));
            String id = positive.getBody().path("id").asText();
            String detail = path + "/" + id;
            var update = new HashMap<>(productUpdateDraft(category, "Ngưỡng đã sửa"));
            var retained = putProduct(admin, id, update);
            assertEquals(200, retained.getStatusCode().value());
            assertEquals(12, retained.getBody().path("minimumStock").asInt(-1));
            update.put("minimumStock", 12);
            assertEquals(retained.getBody(), putProduct(admin, id, update).getBody());
            assertEquals(403, putProduct(staff, id, update).getStatusCode().value());
            assertEquals(403, postProduct(staff, draft).getStatusCode().value());
            assertEquals(12, categories(staff, detail, HttpMethod.GET).getBody().path("minimumStock").asInt(-1));
            var list = categories(staff, path + "?keyword=MIN-IT-B&size=1", HttpMethod.GET);
            assertEquals(12, list.getBody().path("content").get(0).path("minimumStock").asInt(-1));
            assertFalse(list.getBody().path("content").get(0).has("currentStock"));
            draft.put("code", "MIN-IT-INVALID");
            for (Object invalid : Arrays.asList(null, -1, 1.0, 1.5, 2147483648L, true, "1", "", Map.of("x", 1), List.of(1))) {
                draft.put("minimumStock", invalid);
                update.put("minimumStock", invalid);
                assertEquals(400, postProduct(admin, draft).getStatusCode().value(), String.valueOf(invalid));
                assertEquals(400, putProduct(admin, id, update).getStatusCode().value(), String.valueOf(invalid));
            }
            assertEquals(retained.getBody(), categories(admin, detail, HttpMethod.GET).getBody());
            assertMySqlCheck("chk_products_minimum_stock",
                    () -> jdbc.update("UPDATE products SET minimum_stock=-1 WHERE code='MIN-IT-B'"));
            assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                    () -> jdbc.update("UPDATE products SET minimum_stock=NULL WHERE code='MIN-IT-B'"));

            update.put("minimumStock", Integer.MAX_VALUE);
            var edited = CompletableFuture.supplyAsync(() -> putProduct(admin, id, update));
            var stopped = CompletableFuture.supplyAsync(() -> patchProduct(admin, id, Map.of("status", "INACTIVE")));
            assertEquals(200, edited.get(15, TimeUnit.SECONDS).getStatusCode().value());
            assertEquals(200, stopped.get(15, TimeUnit.SECONDS).getStatusCode().value());
            var result = categories(admin, detail, HttpMethod.GET).getBody();
            assertEquals(Integer.MAX_VALUE, result.path("minimumStock").asInt(-1));
            assertEquals("INACTIVE", result.path("status").asText());
            assertEquals(404, categories(staff, detail, HttpMethod.GET).getStatusCode().value());
            jdbc.update("UPDATE categories SET status='INACTIVE' WHERE id=?", category);
            update.put("minimumStock", 0);
            var cleared = putProduct(admin, id, update);
            assertEquals(200, cleared.getStatusCode().value());
            assertEquals(0, cleared.getBody().path("minimumStock").asInt(-1));
            assertNotEquals(result.path("updatedAt"), cleared.getBody().path("updatedAt"));
            assertEquals("INACTIVE", cleared.getBody().path("status").asText());
        } finally {
            jdbc.update("DELETE FROM products WHERE code IN ('MIN-IT-A','MIN-IT-B','MIN-IT-INVALID')");
            jdbc.update("DELETE FROM categories WHERE code='MIN-IT-C'");
        }
    }

    private Map<String, Object> productUpdateDraft(long category, String name) {
        return Map.of("name", name, "categoryId", category, "unit", "Chai", "purchasePrice", "12.34", "sellingPrice", "5");
    }

    private ResponseEntity<JsonNode> putProduct(String token, String id, Map<String, Object> request) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/products/" + id, HttpMethod.PUT, new HttpEntity<>(request, headers), JsonNode.class);
    }

    private Map<String, Object> productRaceDraft(long category) {
        return Map.of("code", "CREATE-PROD-RACE", "name", "Sản phẩm cạnh tranh", "unit", "Chai",
                "categoryId", category, "purchasePrice", 10, "sellingPrice", 5);
    }

    private ResponseEntity<JsonNode> postProduct(String token, Map<String, Object> request) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/products", HttpMethod.POST, new HttpEntity<>(request, headers), JsonNode.class);
    }

    private void insertProduct(String code, long category, String status, String price, String timestamp) {
        jdbc.update("""
                INSERT INTO products(code,name,category_id,unit,purchase_price,selling_price,status,created_at,updated_at)
                VALUES (?, 'Nước suối', ?, 'Chai', ?, 5.00, ?, ?, ?)
                """, code, category, new java.math.BigDecimal(price), status, timestamp, timestamp);
    }

    private void insertCategory(String code, String name, String status, String timestamp) {
        jdbc.update("""
                INSERT INTO categories(code,name,status,created_at,updated_at)
                VALUES (?,?,?,?,?)
                """, code, name, status, timestamp, timestamp);
    }

    @Test
    void categoryQueryPaginatesOrdersAndCountsWithinRole() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            for (int i = 1; i <= 53; i++) {
                insertCategory("QUERY-" + i, "Nhóm phân trang " + i, i % 2 == 0 ? "INACTIVE" : "ACTIVE",
                        i == 1 ? "2026-01-02 08:00:00" : "2026-01-01 08:00:00");
            }
            var first = categoryPage(admin, "");
            assertPage(first, 0, 10, 53, 6, 10);
            assertTrue(first.path("first").asBoolean());
            assertFalse(first.path("last").asBoolean());
            assertEquals(List.of("QUERY-1", "QUERY-53", "QUERY-52"), categoryCodes(first.path("content")).subList(0, 3));
            assertPage(categoryPage(admin, "?page=2&size=10"), 2, 10, 53, 6, 10);
            var last = categoryPage(admin, "?page=5&size=10");
            assertPage(last, 5, 10, 53, 6, 3);
            assertTrue(last.path("last").asBoolean());
            assertPage(categoryPage(admin, "?page=6&size=10"), 6, 10, 53, 6, 0);
            for (int size : List.of(1, 5, 20, 50, 100)) {
                assertPage(categoryPage(admin, "?size=" + size), 0, size, 53, (53 + size - 1) / size, Math.min(53, size));
            }
            assertPage(categoryPage(admin, "?status=INACTIVE"), 0, 10, 26, 3, 10);
            assertPage(categoryPage(admin, "?status=ACTIVE"), 0, 10, 27, 3, 10);
            var staffPage = categoryPage(staff, "?role=ADMIN&keyword=QUERY");
            assertPage(staffPage, 0, 10, 27, 3, 10);
            staffPage.path("content").forEach(row -> assertEquals("ACTIVE", row.path("status").asText()));
            assertEquals(staffPage, categoryPage(staff, "?status=ACTIVE"));
            var forbidden = categories(staff, CATEGORIES + "?status=INACTIVE", HttpMethod.GET);
            assertEquals(403, forbidden.getStatusCode().value());
            assertEquals("FORBIDDEN", forbidden.getBody().path("code").asText());
            assertFalse(forbidden.getBody().has("totalElements"));
            assertEquals(200, me(staff).getStatusCode().value());
        } finally {
            jdbc.update("DELETE FROM categories WHERE code REGEXP '^QUERY-[0-9]+$'");
        }
    }

    @Test
    void categoryQuerySearchesLiteralCodeAndVietnameseNameWithoutDescription() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        try {
            insertCategory("SEARCH_A", "Đồ uống 100% !", "ACTIVE", "2026-01-01 08:00:00");
            insertCategory("SEARCH-B", "Đồ uống đóng chai", "INACTIVE", "2026-01-02 08:00:00");
            insertCategory("SEARCH-C", "Văn phòng phẩm", "ACTIVE", "2026-01-03 08:00:00");
            jdbc.update("UPDATE categories SET description='metadataonly' WHERE code='SEARCH-C'");
            for (String term : List.of("search_a", "SEARCH_A", "_A", "%", "!", "  đồ uống 100% !  ")) {
                assertEquals(List.of("SEARCH_A"), categoryCodes(keywordPage(admin, term, null).path("content")));
            }
            for (String term : List.of("đồ uống", "uống", "uong")) {
                assertEquals(List.of("SEARCH-B", "SEARCH_A"), categoryCodes(keywordPage(admin, term, null).path("content")));
            }
            var collationMatches = jdbc.queryForList(
                    "SELECT code FROM categories WHERE name LIKE ? ORDER BY created_at DESC, id DESC", String.class, "%do uong%");
            assertEquals(collationMatches, categoryCodes(keywordPage(admin, "do uong", null).path("content")));
            assertEquals(List.of("SEARCH-B"), categoryCodes(keywordPage(admin, "uống", "INACTIVE").path("content")));
            assertEquals(List.of("SEARCH_A"), categoryCodes(keywordPage(staff, "uống", null).path("content")));
            assertEquals(3, keywordPage(admin, "  ", null).path("totalElements").asInt());
            for (String term : List.of("metadataonly", "không tồn tại", "O'Reilly", "\\")) {
                assertPage(keywordPage(admin, term, null), 0, 10, 0, 0, 0);
            }
        } finally {
            jdbc.update("DELETE FROM categories WHERE code IN ('SEARCH_A','SEARCH-B','SEARCH-C')");
        }
    }

    @Test
    void categoryQueryRejectsInvalidParametersAndStatisticsFollowWrites() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        for (String query : List.of("page=-1", "page=abc", "page=", "page=2147483648", "page=214748365&size=10",
                "size=0", "size=-1", "size=101", "size=abc", "size=1.5", "status=ALL", "status=active", "status=",
                "keyword=" + "x".repeat(101))) {
            var response = categories(admin, CATEGORIES + "?" + query, HttpMethod.GET);
            assertEquals(400, response.getStatusCode().value(), query);
            assertEquals("INVALID_PARAMETER", response.getBody().path("code").asText());
        }
        try {
            assertPage(categoryPage(admin, ""), 0, 10, 0, 0, 0);
            var created = postCategory(admin, Map.of("code", "QUERY-STATS", "name", "Danh mục thống kê"));
            assertEquals(201, created.getStatusCode().value());
            assertCategoryStatistics(admin, 1, 1, 0);
            assertCategoryStatistics(staff, 1, 1, null);
            assertEquals(200, patchCategory(admin, created.getBody().path("id").asText(),
                    Map.of("status", "INACTIVE")).getStatusCode().value());
            assertCategoryStatistics(admin, 1, 0, 1);
            assertCategoryStatistics(staff, 0, 0, null);
            assertUnauthorized(categories(null, CATEGORIES + "/statistics", HttpMethod.GET));
        } finally {
            jdbc.update("DELETE FROM categories WHERE code='QUERY-STATS'");
        }
    }

    @Test
    void categoryQueryReturnsSafeErrorWhenMySqlReadIsBlocked() throws Exception {
        String admin = loginToken(ADMIN, "ADMIN");
        try (var connection = jdbc.getDataSource().getConnection(); var locker = connection.createStatement()) {
            locker.execute("LOCK TABLES categories WRITE");
            try {
                var response = categories(admin, CATEGORIES, HttpMethod.GET);
                assertEquals(500, response.getStatusCode().value());
                assertEquals("SERVER_ERROR", response.getBody().path("code").asText());
                assertEquals(Set.of("code", "message", "errors"), response.getBody().properties().stream()
                        .map(Map.Entry::getKey).collect(java.util.stream.Collectors.toSet()));
            } finally {
                locker.execute("UNLOCK TABLES");
            }
        }
        assertPage(categoryPage(admin, ""), 0, 10, 0, 0, 0);
    }

    private JsonNode categoryPage(String token, String query) {
        var response = categories(token, CATEGORIES + query, HttpMethod.GET);
        assertEquals(200, response.getStatusCode().value());
        return response.getBody();
    }

    private JsonNode keywordPage(String token, String term, String status) {
        var builder = org.springframework.web.util.UriComponentsBuilder.fromUriString(http.getRootUri() + CATEGORIES)
                .queryParam("keyword", "{term}");
        if (status != null) builder.queryParam("status", status);
        var headers = new HttpHeaders();
        headers.setBearerAuth(token);
        var response = http.exchange(builder.encode().buildAndExpand(term).toUri(), HttpMethod.GET,
                new HttpEntity<>(headers), JsonNode.class);
        assertEquals(200, response.getStatusCode().value());
        return response.getBody();
    }

    private static void assertPage(JsonNode result, int page, int size, int total, int pages, int items) {
        assertEquals(page, result.path("page").asInt());
        assertEquals(size, result.path("size").asInt());
        assertEquals(total, result.path("totalElements").asInt());
        assertEquals(pages, result.path("totalPages").asInt());
        assertTrue(result.path("content").isArray());
        assertEquals(items, result.path("content").size());
    }

    private void assertCategoryStatistics(String token, int total, int active, Integer inactive) {
        var response = categories(token, CATEGORIES + "/statistics", HttpMethod.GET);
        assertEquals(200, response.getStatusCode().value());
        var stats = response.getBody();
        assertEquals(total, stats.path("total").asInt());
        assertEquals(active, stats.path("active").asInt());
        if (inactive == null) assertFalse(stats.has("inactive"));
        else assertEquals(inactive.intValue(), stats.path("inactive").asInt());
    }

    private static List<String> categoryCodes(JsonNode rows) {
        List<String> codes = new ArrayList<>();
        rows.forEach(row -> codes.add(row.path("code").asText()));
        return codes;
    }

    private ResponseEntity<JsonNode> categories(String token, String path, HttpMethod method) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(path, method, new HttpEntity<>(headers), JsonNode.class);
    }

    @Test
    void readsAndUpdatesOnlyOwnProfileWithoutInvalidatingSession() {
        String admin = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        long staffVersion = version(STAFF);
        String staffHash = passwordHash(STAFF);
        for (String email : List.of(ADMIN, STAFF)) {
            String token = email.equals(ADMIN) ? admin : staff;
            var original = profile(HttpMethod.GET, token, null);
            assertEquals(HttpStatus.OK, original.getStatusCode());
            var before = original.getBody();
            assertEquals(email, before.path("email").asText());
            var payload = Map.of("fullName", "  Nguyễn Ánh Hồng ", "phone", " +84 912 345 678 ", "address", " Hà Nội ");
            var response = profile(HttpMethod.PUT, token, payload);
            assertEquals(HttpStatus.OK, response.getStatusCode());
            var saved = response.getBody();
            assertEquals("Nguyễn Ánh Hồng", saved.path("fullName").asText());
            assertEquals("+84912345678", saved.path("phone").asText());
            assertEquals("Hà Nội", saved.path("address").asText());
            for (String key : List.of("id", "email", "role", "status", "createdAt")) assertEquals(before.get(key), saved.get(key));
            assertNotEquals(before.get("updatedAt"), saved.get("updatedAt"));
            for (String key : List.of("password", "passwordHash", "tokenVersion", "approvedBy")) assertFalse(saved.has(key));
            assertEquals(saved, profile(HttpMethod.GET, token, null).getBody());
            assertEquals(saved, profile(HttpMethod.PUT, token, payload).getBody());
            assertEquals("Nguyễn Ánh Hồng", me(token).getBody().path("fullName").asText());
        }
        Map<String, Object> clear = new HashMap<>();
        clear.put("fullName", "STAFF cá nhân");
        clear.put("phone", null);
        clear.put("address", " ");
        var cleared = profile(HttpMethod.PUT, staff, clear);
        assertEquals(HttpStatus.OK, cleared.getStatusCode());
        assertTrue(cleared.getBody().path("phone").isNull());
        assertTrue(cleared.getBody().path("address").isNull());
        assertEquals("Nguyễn Ánh Hồng", profile(HttpMethod.GET, admin, null).getBody().path("fullName").asText());
        assertEquals(staffVersion, version(STAFF));
        assertTrue(staffHash.equals(passwordHash(STAFF)), "Profile editing changed the password hash");
    }

    @Test
    void rejectsInvalidFieldsAndProtectedProperties() {
        String staff = loginToken(STAFF, "STAFF");
        var before = profile(HttpMethod.GET, staff, null).getBody();
        var cases = List.of(Map.of("fullName", ""), Map.of("fullName", "   "), Map.of("fullName", "a".repeat(101)),
                Map.of("fullName", "Hợp lệ", "phone", "1234"), Map.of("fullName", "Hợp lệ", "address", "a".repeat(256)));
        for (var payload : cases) assertEquals(HttpStatus.BAD_REQUEST, profile(HttpMethod.PUT, staff, payload).getStatusCode());
        for (String field : List.of("id", "email", "role", "roleId", "status", "password", "passwordHash",
                "tokenVersion", "createdAt", "updatedAt", "approvedBy", "approvedAt")) {
            Object value = switch (field) {
                case "id" -> jdbc.queryForObject("SELECT id FROM users WHERE email=?", Long.class, ADMIN);
                case "role" -> "ADMIN";
                case "status" -> "ACTIVE";
                default -> 1;
            };
            assertEquals(HttpStatus.BAD_REQUEST, profile(HttpMethod.PUT, staff, Map.of("fullName", "Hợp lệ", field, value)).getStatusCode());
        }
        assertEquals(before, profile(HttpMethod.GET, staff, null).getBody());
        assertUnauthorized(profile(HttpMethod.GET, null, null));
        assertUnauthorized(profile(HttpMethod.PUT, null, Map.of("fullName", "Hợp lệ")));
    }

    @Test
    void profileRacingWithLogoutOrLockCannotRestoreTokenOrStatus() throws Exception {
        String staff = loginToken(STAFF, "STAFF");
        long before = version(STAFF);
        var edit = CompletableFuture.supplyAsync(() -> profile(HttpMethod.PUT, staff, Map.of("fullName", "Đổi tên lúc logout")));
        assertEquals(HttpStatus.OK, logout(staff).getStatusCode());
        assertTrue(Set.of(200, 401).contains(edit.get(15, TimeUnit.SECONDS).getStatusCode().value()));
        assertEquals(before + 1, version(STAFF));
        assertUnauthorized(profile(HttpMethod.GET, staff, null));

        String fresh = loginToken(STAFF, "STAFF");
        String admin = loginToken(ADMIN, "ADMIN");
        long id = me(fresh).getBody().path("id").asLong();
        var headers = new HttpHeaders();
        headers.setBearerAuth(admin);
        String target = "/api/v1/admin/staff-accounts/" + id;
        var concurrent = CompletableFuture.supplyAsync(() -> profile(HttpMethod.PUT, fresh, Map.of("fullName", "Đổi tên lúc khóa")));
        try {
            assertEquals(HttpStatus.OK, http.exchange(target + "/lock", HttpMethod.PATCH,
                    new HttpEntity<>(headers), JsonNode.class).getStatusCode());
            assertTrue(Set.of(200, 401).contains(concurrent.get(15, TimeUnit.SECONDS).getStatusCode().value()));
            assertEquals(before + 2, version(STAFF));
            assertEquals("LOCKED", jdbc.queryForObject("SELECT status FROM users WHERE id=?", String.class, id));
            assertUnauthorized(profile(HttpMethod.PUT, fresh, Map.of("fullName", "Phiên đã bị khóa")));
        } finally {
            assertEquals(HttpStatus.OK, http.exchange(target + "/unlock", HttpMethod.PATCH,
                    new HttpEntity<>(headers), JsonNode.class).getStatusCode());
        }
        assertUnauthorized(profile(HttpMethod.GET, fresh, null));
    }

    private ResponseEntity<JsonNode> profile(HttpMethod method, String token, Object body) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(PROFILE, method, new HttpEntity<>(body, headers), JsonNode.class);
    }

    @Test
    void adminLogoutRevokesBothSessionsAndPreservesAccountAndOtherUser() {
        String admin = loginToken(ADMIN, "ADMIN");
        String anotherAdminSession = loginToken(ADMIN, "ADMIN");
        String staff = loginToken(STAFF, "STAFF");
        long before = version(ADMIN);
        String hash = passwordHash(ADMIN);
        assertFalse(me(admin).getBody().has("tokenVersion"));
        assertEquals(HttpStatus.OK, logout(admin).getStatusCode());
        assertEquals(before + 1, version(ADMIN));
        assertUnauthorized(me(admin));
        assertUnauthorized(me(anotherAdminSession));
        var headers = new HttpHeaders();
        headers.setBearerAuth(admin);
        assertUnauthorized(http.exchange("/api/v1/admin/staff-accounts", HttpMethod.GET,
                new HttpEntity<>(headers), JsonNode.class));
        assertEquals(HttpStatus.OK, me(staff).getStatusCode());
        String fresh = loginToken(ADMIN, "ADMIN");
        assertUnauthorized(logout(admin));
        assertEquals(HttpStatus.OK, me(fresh).getStatusCode());
        assertEquals("ADMIN", me(fresh).getBody().path("role").asText());
        assertEquals("ACTIVE", jdbc.queryForObject("SELECT status FROM users WHERE email=?", String.class, ADMIN));
        assertTrue(hash.equals(passwordHash(ADMIN)), "Logout modified the password hash");
    }

    @Test
    void concurrentStaffLogoutIncrementsVersionOnlyOnce() throws Exception {
        String staff = loginToken(STAFF, "STAFF");
        long before = version(STAFF);
        var first = CompletableFuture.supplyAsync(() -> logout(staff).getStatusCode().value());
        var second = CompletableFuture.supplyAsync(() -> logout(staff).getStatusCode().value());
        assertEquals(Set.of(200, 401), Set.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)));
        assertEquals(before + 1, version(STAFF));
        String fresh = loginToken(STAFF, "STAFF");
        assertUnauthorized(logout(staff));
        assertEquals(HttpStatus.OK, me(fresh).getStatusCode());
    }

    @Test
    void failedDatabaseUpdateDoesNotReportLogoutSuccess() {
        long before = version(STAFF);
        jdbc.update("UPDATE users SET token_version=? WHERE email=?", Long.MAX_VALUE, STAFF);
        try {
            String token = loginToken(STAFF, "STAFF");
            var failure = logout(token);
            assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, failure.getStatusCode());
            assertEquals("SERVER_ERROR", failure.getBody().path("code").asText());
            assertEquals(Long.MAX_VALUE, version(STAFF));
            assertEquals(HttpStatus.OK, me(token).getStatusCode());
        } finally {
            jdbc.update("UPDATE users SET token_version=? WHERE email=?", before, STAFF);
        }
    }

    private long version(String email) {
        return jdbc.queryForObject("SELECT token_version FROM users WHERE email=?", Long.class, email);
    }

    private String passwordHash(String email) {
        return jdbc.queryForObject("SELECT password_hash FROM users WHERE email=?", String.class, email);
    }

    private String loginToken(String email, String role) {
        return token(login(Map.of("email", email, "password", PASSWORD)), role);
    }

    private ResponseEntity<JsonNode> logout(String token) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(LOGOUT, HttpMethod.POST, new HttpEntity<>(headers), JsonNode.class);
    }

    @Test
    void deniesUnlistedMethodsAndRoutesEvenForAdmin() {
        String admin = token(login(Map.of("email", ADMIN, "password", PASSWORD)), "ADMIN");
        String staff = token(login(Map.of("email", STAFF, "password", PASSWORD)), "STAFF");
        for (String token : List.of(admin, staff)) {
            var headers = new HttpHeaders();
            headers.setBearerAuth(token);
            var request = new HttpEntity<>(headers);
            for (String path : List.of("/api/v1/unlisted", "/api/v1/admin/unlisted")) {
                var denied = http.exchange(path, HttpMethod.GET, request, JsonNode.class);
                assertEquals(HttpStatus.FORBIDDEN, denied.getStatusCode());
                assertEquals("FORBIDDEN", denied.getBody().path("code").asText());
            }
            assertEquals(HttpStatus.FORBIDDEN, http.exchange("/api/v1/admin/staff-accounts",
                    HttpMethod.DELETE, request, JsonNode.class).getStatusCode());
        }
    }

    private static void assertUnauthorized(ResponseEntity<JsonNode> response) {
        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        assertEquals("Bearer", response.getHeaders().getFirst(HttpHeaders.WWW_AUTHENTICATE));
        assertEquals("UNAUTHENTICATED", response.getBody().path("code").asText());
    }

    @Test
    void rejectsIssuedTokenWhenItsAccountNoLongerExists() {
        String removed = "removed-audit-it@example.invalid";
        create(removed, "STAFF", "ACTIVE");
        String token = loginToken(removed, "STAFF");
        assertEquals(HttpStatus.OK, me(token).getStatusCode());
        assertEquals(1, jdbc.update("DELETE FROM users WHERE email=?", removed));
        assertUnauthorized(me(token));
    }

    @Test
    void rechecksAccountStatusAfterIssuingToken() {
        String token = token(login(Map.of("email", STAFF, "password", PASSWORD)), "STAFF");
        jdbc.update("UPDATE users SET status='LOCKED' WHERE email=?", STAFF);
        try {
            assertEquals(HttpStatus.UNAUTHORIZED, me(token).getStatusCode());
            assertUnauthorized(productKeyword(token, "Nước"));
            assertUnauthorized(categories(token, "/api/v1/products/statistics", HttpMethod.GET));
        } finally {
            jdbc.update("UPDATE users SET status='ACTIVE' WHERE email=?", STAFF);
        }
    }

    @Test
    void limitsRepeatedFailedLogins() {
        var request = Map.of("email", "limited-login@example.invalid", "password", "wrong");
        for (int i = 0; i < 5; i++) assertEquals(HttpStatus.UNAUTHORIZED, login(request).getStatusCode());
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, login(request).getStatusCode());
    }

    @Test
    void requiresAValidConfiguredKey() {
        String database = "jdbc:mysql://127.0.0.1:3306/stockflow_mini_test";
        assertThrows(IllegalStateException.class, () -> new JwtService("", 1800, database));
        assertThrows(IllegalStateException.class, () -> new JwtService("wrong!", 1800, database));
    }

    @Test
    void healthAndCorsRemainPublic() {
        assertEquals(HttpStatus.OK, http.getForEntity("/api/v1/health", JsonNode.class).getStatusCode());
        var headers = new HttpHeaders();
        headers.setOrigin("http://localhost:5173");
        headers.setAccessControlRequestMethod(HttpMethod.POST);
        headers.setAccessControlRequestHeaders(List.of("content-type"));
        var response = http.exchange(LOGIN, HttpMethod.OPTIONS, new HttpEntity<>(headers), Void.class);
        assertTrue(response.getStatusCode().is2xxSuccessful());
        assertEquals("http://localhost:5173", response.getHeaders().getAccessControlAllowOrigin());
    }

    private ResponseEntity<JsonNode> login(Map<String, String> request) {
        return http.postForEntity(LOGIN, request, JsonNode.class);
    }

    private ResponseEntity<JsonNode> me(String token) {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange(ME, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
    }

    private String token(ResponseEntity<JsonNode> response, String role) {
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNotNull(response.getBody());
        var body = response.getBody();
        assertEquals(role, body.path("user").path("role").asText());
        assertFalse(body.path("user").has("passwordHash"));
        assertFalse(body.has("password"));
        assertEquals("Bearer", body.path("tokenType").asText());
        assertTrue(body.path("expiresIn").asLong() > 0);
        String token = body.path("accessToken").asText();
        assertFalse(token.isBlank());
        return token;
    }

    private String signed(String subject, Instant expiresAt, byte[] key) throws JOSEException {
        var claims = new JWTClaimsSet.Builder().issuer("stockflow-test").subject(subject)
                .issueTime(Date.from(Instant.now().minusSeconds(120))).expirationTime(Date.from(expiresAt))
                .jwtID(UUID.randomUUID().toString()).claim("ver", 0L).build();
        var jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(key));
        return jwt.serialize();
    }
}
