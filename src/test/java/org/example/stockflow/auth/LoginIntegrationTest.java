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
        for (String email : created) jdbc.update("DELETE FROM users WHERE email=?", email);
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
            assertUnauthorized(categories(invalid, CATEGORIES, HttpMethod.GET));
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
                    HttpMethod.POST, request, JsonNode.class).getStatusCode());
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
