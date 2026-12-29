# Báo cáo audit Phase 1

## Phạm vi và mốc kiểm tra

Phase 0 về cấu hình và nền tảng, Phase 1 về đăng ký, đăng nhập, RBAC, logout, hồ sơ và đổi mật khẩu. HEAD `51363fd` có sẵn working tree chưa commit. Đã kiểm kê 132 file tracked và 33 file untracked tại mốc đầu, gồm source và asset/config. Kiểm kê sau khi thêm kiểm thử issuer có 30 Java file ứng dụng, 31 file frontend TS/TSX/CSS và 71 asset trong frontend/src/assets và frontend/public. Có 6 REST controller, 5 Spring service (tính UserDetailsService), 2 repository, 2 entity, 13 record DTO/record tham gia hợp đồng hoặc principal, 8 component trang, 1 hook xác thực dùng chung, 14 endpoint và 4 migration. [Cây thư mục](../README.md) · [Hợp đồng endpoint](api-specification.md)

Java 17.0.12, Gradle 8.14.9, Spring Boot 3.5.16, Spring Security 6.5.11, Flyway 11.7.2, Nimbus 9.37.4, MySQL 8.0.45, Connector/J 9.7.0. Node 22.18.0/npm 10.9.3, React 19.3.1, TypeScript 7.0.2, Vite 8.4.4, Ant Design 6.7.4, Axios 1.23.0. C còn khoảng 1.7 GiB và D còn khoảng 51 GiB ở lần đo audit.

Các biến DB_*, TEST_DB_*, JWT_SECRET, JWT_EXPIRATION_SECONDS và GRADLE_USER_HOME đã cấu hình. VITE_API_BASE_URL không có trong phiên backend, có mặc định ở frontend và được đặt rõ trong Edge test. ADMIN_BOOTSTRAP_* chỉ được nạp vào tiến trình CLI khi tạo tài khoản thử.

## Findings và xử lý

| ID | Mức | Bằng chứng / vị trí | Nguyên nhân và tác động | Sửa và rủi ro hồi quy |
| --- | --- | --- | --- | --- |
| AUD-01 | P1 | JwtService và cách nạp JWT_SECRET cho hai schema | Issuer dùng chung trước audit. Hai môi trường dựa vào cùng bộ claim nhận diện dù ID người dùng chỉ có ý nghĩa trong từng schema. | Test dùng issuer stockflow-test, Development giữ stockflow. JwtServiceTest kiểm tra hai chiều bằng cùng khóa test để cô lập tác động issuer. Token Test cũ cần đăng nhập lại. |
| AUD-02 | P2 | StockFlowUserDetailsService và JwtService | Phiên bản được đọc từ Number tổng quát, có thể làm mất phần thập phân. Subject được chuyển sang số ở tầng truy vấn. | Chỉ nhận Integer/Long cho phiên bản và subject số nguyên dương; kiểm thử hồi quy login, logout, đổi mật khẩu và JWT sai dữ liệu. |
| AUD-03 | P2 | AuthService, LoginPrincipal, ChangePasswordIntegrationTest | Cần bằng chứng trực tiếp cho thời điểm login đã xác minh mật khẩu cũ nhưng password change đã commit trước lúc phát token. | Kiểm thử thứ tự cố định trên MySQL, dùng snapshot principal của lần xác minh trước cập nhật. JWT từ snapshot cũ trả 401, JWT mới hoạt động. Không tuyển token_version mới cho snapshot cũ. |
| AUD-04 | P2 | Vite build, monolithic entry | JS minify 1,178.77 kB, gzip 371.81 kB. | Ghi nợ kỹ thuật. Cân nhắc route splitting khi thêm module. |
| AUD-05 | P3 | AdminBootstrap, PasswordPolicy | Giới hạn byte bị lặp trong CLI. | Dùng cùng helper với đăng ký và đổi mật khẩu. Kiểm tra CLI trong regression. |
| AUD-06 | P3 | Git inventory và docs | Thiếu README vận hành và tài liệu API, schema, kiến trúc, readiness. | Bổ sung tài liệu theo source và dữ liệu kiểm tra thực tế. |

Cách tách issuer giảm nguy cơ nhận nhầm JWT do hai schema dùng chung cấu hình local. Chính sách phát hành thực tế vẫn cần mỗi môi trường có khóa riêng. Những token đã phát trước audit chịu hạn dùng đã cấu hình, và audit không thay khóa Development. [Spring Security Resource Server](https://docs.spring.io/spring-security/reference/6.5/servlet/oauth2/resource-server/jwt.html)

## Đối chiếu nghiệp vụ

| Nghiệp vụ | Tài liệu | Backend | Frontend | Database | Bằng chứng |
| --- | --- | --- | --- | --- | --- |
| ADMIN nội bộ, duy nhất | BR-ACCOUNT-01/02 | CLI và transaction bootstrap | Web đăng ký STAFF | generated slot UNIQUE | RegistrationIntegrationTest, CLI thật |
| STAFF PENDING và duyệt | BR-ACCOUNT-03–08 | DTO, khóa hàng và transition | Form và bảng Tài khoản & quyền | CHECK, FK audit | RegistrationIntegrationTest, Edge |
| Login và RBAC | BR-RBAC-01–10 | BCrypt, SecurityFilterChain và JWT | guard, sidebar theo role | role FK, status/version | LoginIntegrationTest, Edge |
| Logout | BR-LOGOUT-01–10 | conditional update | xác nhận, cleanup, replace | token_version | LoginIntegrationTest và Edge |
| Profile | BR-PROFILE-01–10 | principal, DTO, khóa hàng | form, header, avatar | V4 contact, timestamps | LoginIntegrationTest, Edge |
| Password | BR-PASSWORD-01–13 | BCrypt, row lock, atomic update và rate limit | form, không retry, cleanup | hash/version/timestamp | ChangePasswordIntegrationTest, Edge |

## Dữ liệu và kiến trúc

Development có 1 ADMIN, 1 STAFF, bootstrap consumed. Số bản ghi có email trùng, role/FK sai, status ngoài tập, phiên bản âm, contact quá dài, cặp thông tin duyệt lệch hoặc lý do từ chối thiếu đều bằng 0. Test bắt đầu không có tài khoản và bootstrap chưa consumed. Đối chiếu [thiết kế database](database-design.md).

JPA dùng constructor injection, query có tham số và DTO, không serialize User. Role được lấy sẵn trong luồng xác thực, trang quản lý trả bản ghi STAFF và dữ liệu audit tối thiểu. Đường đọc phân trang dùng truy vấn đếm của Spring Data, tìm substring có thể cần đo lại khi dữ liệu lớn. Lỗi thiếu/sai token và trái quyền phân biệt rõ. API error 500 được rút gọn, phản hồi không kèm stacktrace.

React dùng một Axios instance và AuthContext, abort GET trang quản lý và hồ sơ khi unmount. Axios chỉ gửi Bearer đúng origin/base path và chỉ xử lý 401 của phiên khớp. Route guard chờ xác minh, 403 giữ phiên, thao tác ghi không tự retry. Hạn chế đã ghi ở [Technical Debt](technical-debt.md).

## Secret và dependency

- Quét mẫu JWT, private key và các phép gán secret rõ ràng trong source tracked/untracked và patch history local. Không có dòng khớp mẫu. Chỉ tìm thấy `frontend/.env.example` khi kiểm kê file env trong workspace. Scan theo mẫu có giới hạn và không thay thế công cụ quét chuyên dụng.
- `npm audit --json` hoàn tất sau khi được phép truy cập registry, trả 0 advisory. Đây là kết quả của registry tại thời điểm audit. [npm audit](https://docs.npmjs.com/cli/commands/npm-audit/)
- Gradle runtimeClasspath resolve được. Đã đối chiếu một số advisory chính thức. Nimbus 9.37.4 nằm trong bản vá của CVE-2025-53864. Advisory Spring Authorization Server CVE-2026-59402 và Spring MVC PDF CVE-2026-123889 thuộc các thành phần dự án không dùng. Quét advisory tự động toàn cây Maven: **NOT VERIFIED**. [Nimbus advisory](https://github.com/advisories/GHSA-xwmg-2g98-w7v9) · [Spring Authorization Server](https://spring.io/security/cve-2026-59402/) · [Spring MVC PDF](https://spring.io/security/cve-2026-123889/)

## Giới hạn nghiệm thu

Giữ nguyên V1–V4. Tài khoản Test được giới hạn vào stockflow_mini_test, không có quyền tạo schema biệt lập toàn cục. Việc replay V1–V4 trên schema trống trong đợt này cần schema riêng được cấp sẵn. Không reset các schema hiện có. Kết quả nâng cấp V3 → V4 với dữ liệu cũ đã có từ Task 13 và được đối chiếu lịch sử trong audit.

Các quan sát hiệu năng chỉ áp dụng tập dữ liệu local. Không có công cụ coverage cho phép báo line/branch coverage.

## Regression đã chạy

| Nhóm | PASS | FAIL | BLOCKED / NOT VERIFIED |
| --- | ---: | ---: | --- |
| Gradle/JUnit, kết quả lượt cuối | 37 | 0 | 0 skipped |
| Backend compileJava và build | 2 | 0 | — |
| Frontend build và lint (Oxlint) | 2 | 0 | — |
| Edge, hành trình chính Phase 1 | 1 suite | 0 | — |
| Edge, logout offline và 401 cũ đến sau phiên mới | 1 suite | 0 | — |
| CLI khởi tạo ADMIN chạy lần thứ hai trên Test | 1 | 0 | — |
| MySQL Development, startup và Flyway validate | 1 | 0 | — |
| MySQL, chạy lại V1–V4 trên schema trống | — | — | BLOCKED, thiếu schema biệt lập được cấp quyền |
| Dependency audit npm | 1 | 0 | — |
| Advisory scan tự động toàn cây Maven | — | — | NOT VERIFIED |

Kết quả JUnit ở `build/reports/tests/test/index.html`. Tách số method JUnit khỏi số suite Edge, mỗi suite gồm nhiều kiểm tra. Edge đã chạy đăng ký, duyệt, RBAC, cả hai hồ sơ, đổi mật khẩu, Back/Reload, hai context, lỗi offline ở login/registration/profile/change password, mất phản hồi sau commit và phản hồi đến muộn. Có kiểm tra thêm JWT của tài khoản đã xóa, chạy approve/reject đồng thời, kết quả xác minh login cũ sau password change, issuer tách biệt và giữ một lần update trong các race. Development Health Check trả UP, Flyway xác thực bốn migration thành công.

## Quyết định

**PHASE 1 FINAL ACCEPTANCE: CONDITIONAL GO** cho phát triển local. Có 6 finding, 5 đã xử lý, còn AUD-04 về bundle. Không còn P0/P1 đã xác nhận chưa xử lý trong phạm vi local. Các điều kiện còn lại là chạy lại V1–V4 khi có schema trống biệt lập được cấp quyền, và quét advisory toàn cây Maven trước khi nghiệm thu triển khai ngoài local. Kiến trúc, API, phân quyền, UI và kiểm thử hiện tại có thể dùng làm nền Phase 2 sau khi người dùng xác nhận.

