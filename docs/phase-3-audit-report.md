# Phase 3 — Báo cáo audit

## Phạm vi

Audit Task 20–28, hồi quy nền tảng, tài khoản và danh mục. Bài kiểm thử ghi dữ liệu dùng MySQL Test. Đối chiếu dữ liệu Development bằng fingerprint của products, categories, users, roles, admin_bootstrap và lịch sử Flyway trước và sau. Nội dung kiểm thử hoặc số đo localhost chỉ đại diện cho fixture kiểm tra.

## Môi trường

Java 17.0.12, Spring Boot 3.5.16, Gradle 8.14.9, Node.js 22.18.0, npm 10.9.3, Vite 8.4.4 và MySQL 8.0.45. Development dùng `stockflow_mini` với `stockflow_app`. Test dùng `stockflow_mini_test` với `stockflow_test`. JWT được nạp và kiểm tra độ dài khóa mà không xuất giá trị. Health trả UP. OPTIONS trên các đường dẫn Product kiểm tra được origin Development dự kiến. Lần đo dung lượng gần nhất ghi nhận 12.582 MiB trống trên C và 52.715 MiB trống trên D.

## Database và kiến trúc

MySQL 8.0.45. Các schema StockFlow có Flyway V1–V7 cùng checksum và trạng thái thành công. SHOW CREATE TABLE xác nhận PK, unique code, FK RESTRICT, CHECK giá và trạng thái, cột minimum_stock INT NOT NULL DEFAULT 0 và CHECK không âm. Truy vấn đối chiếu ban đầu cho 0 orphan và 0 dữ liệu âm hoặc timestamp đảo chiều. Fresh và replay V6→V7 được chạy lại trên tiến trình MySQL Test tạm, có tài khoản riêng. Replay đối chiếu cột cũ, dữ liệu danh mục, role, user, bootstrap và lịch sử V1–V6.

Controller bind request và phản hồi DTO. Service xác định phạm vi và transaction. Repository giữ điều kiện quyền cùng WHERE cho SELECT lẫn COUNT. Fetch join danh mục nhiều-một tránh tải danh mục theo từng row. Sort chỉ dùng whitelist và ID giảm dần. Khóa dòng Product chung cho PUT/PATCH, khóa danh mục đích khi tạo hoặc chuyển. Unique index xử lý tranh chấp mã. Các test kiểm tra rollback khi khóa quá hạn, no-op timestamp và bảo toàn trường ghi đồng thời.

## Security và frontend

Spring Security phân quyền theo method và path. READ của STAFF chỉ ACTIVE. OPTIONS áp dụng origin cấu hình. DTO từ chối trường không hỗ trợ, mã chính xác chỉ ADMIN và options STAFF chiếu ID/tên. Exception handler dùng error contract chung. Kiểm tra phòng thủ dùng các trường hợp phiên thiếu, phiên sai, phiên không còn hợp lệ, quyền và metadata với schema Test.

ProductPage giữ keyword/filter/page/size/sort trong URL. Callback kiểm tra token hiện tại, request ID và AbortController. Form có xác nhận khi lưu sau gián đoạn và không tự gửi lại mutation. Axios chỉ xóa phiên khi response 401 thuộc token đang dùng. Logout không hoàn tác một transaction đã commit trước khi response tới.

Kiểm tra UI giữ Sidebar, Header, Logo, Avatar và DashboardLayout. Source theme vẫn dùng #006400, #7FFF00 và Inter. Checklist thủ công giữ lại các tổ hợp viewport và phím ngoài những ca trình duyệt tự động kiểm tra.

## Đo hiệu năng MySQL Test

Fixture có 323 sản phẩm, 258 ACTIVE, hai danh mục, tên lặp, nhiều mức giá và ngưỡng. Mỗi endpoint được gọi warm-up một lần rồi đo 3 lần tuần tự. Kích thước là số byte JSON chưa nén. Các số đo gồm thời gian qua HTTP, xác thực, query và nhận response trên localhost.

| Ca | Khoảng thời gian quan sát | Payload |
| --- | --- | --- |
| Danh sách ADMIN và STAFF | 39–47,1 ms và 34,6–36,8 ms | 3.268 và 3.263 byte |
| Detail | 28,6–50 ms | 325 byte |
| Keyword + danh mục + trạng thái | 27,4–30,7 ms | 3.417 byte |
| Offset 300 | 29,7–69,5 ms | 3.255 byte |
| Thống kê STAFF | 22,9–23,3 ms | 26 byte |
| Dropdown STAFF | 19,3–22,7 ms | 106 byte |
| Tra cứu chính xác mã | 21–22,5 ms | 4 byte |

EXPLAIN cho thấy Detail dùng PRIMARY. Kiểm tra chính xác mã dùng `uk_products_code`. COUNT theo trạng thái dùng `idx_products_status_created_id`; COUNT lọc kết hợp và EXISTS của dropdown trong lần đo dùng `idx_products_category`. Danh sách mặc định và offset sâu của fixture dùng quét bảng và filesort. Truy vấn Hibernate thực tế có LIMIT và count riêng khi cần. Integration test xác nhận fetch join trả Category mà không tải riêng từng bản ghi. [Số đo và EXPLAIN đầy đủ](../build/qa/phase3-metrics-beabc5317313/phase3-metrics.json)

## Phân loại vấn đề

| Mức | Phát hiện | Xử lý |
| --- | --- | --- |
| P2 | Bundle Vite vượt ngưỡng cảnh báo. LIKE chứa chuỗi con và offset sâu có thể tăng chi phí. | Ghi nhận số đo và giới hạn. Giữ ngưỡng cảnh báo và index hiện tại. |
| P3 | QA cũ ký lại token thử nghiệm chỉ để kiểm tra phản hồi 401. | Đổi QA danh sách và chi tiết sang thu hồi qua API thật. Ca hết hạn dùng JWT Test do server cấp. |
| P3 | Hai kịch bản Edge cũ của danh sách và tạo sản phẩm đọc trạng thái UI trước khi thao tác ổn định. | Giữ response của một lần reload tại mạng để kiểm tra loading/error. Chờ input hiển thị, giá trị đã nhập, lựa chọn danh mục và nút submit sẵn sàng. Cả hai lượt chạy lại đạt. |
| P3 | Kịch bản sắp xếp/phân trang có lần nhấn dropdown kích thước trang bị timeout. | Lượt chạy lại dùng focus và phím để mở combobox, sau đó kiểm tra aria-expanded. |
| P3 | Kịch bản bàn phím ban đầu không kích hoạt nút chi tiết trong Edge headless. | Lượt chạy lại xác nhận focus, gửi Space và kiểm tra Escape. Luồng đã đạt. |
| P3 | Ba GET độc lập có thể quan sát các lần ghi khác nhau. | Giữ hợp đồng và ghi rõ tại checklist. |
| P3 | ID Long trên API có thể vượt miền số nguyên an toàn của JavaScript ở quy mô rất lớn. | Theo dõi trong nợ kỹ thuật. Thay contract ID cần quyết định riêng. |

## Bằng chứng và kết luận

Gradle chạy lại bằng `compileJava test build --rerun-tasks`, 74 test đạt, 0 lỗi và 0 bỏ qua. Frontend lint/build đạt, cảnh báo bundle lớn vẫn hiện. XML Gradle có 8 test đổi mật khẩu, 8 đăng ký, 52 integration đăng nhập và các nhóm tài khoản/danh mục/sản phẩm, 1 JWT, 1 giới hạn thử sai, 2 chuẩn hóa keyword và 2 nền tảng.

| Hạng mục | Kết quả mới và bằng chứng |
| --- | --- |
| Phase 0 và 1 | Gradle PASS. Health, CORS và datasource Development được kiểm tra. Đăng ký, phê duyệt, tài khoản và phiên có integration test. Profile và mật khẩu chưa chạy riêng trên Edge trong lượt audit này. |
| Phase 2 | Task 19 Edge PASS, gồm tạo/sửa/đổi trạng thái, lọc, phân trang và quyền STAFF. |
| Task 20 | Edge PASS khi chạy lại. Empty, loading, lỗi mạng, retry, giá VND và quyền route. |
| Task 21 | Edge PASS khi chạy lại. Tạo, mã trùng, hủy và xác nhận mã sau phản hồi POST bị mất. |
| Task 22 | Edge PASS. Đọc chi tiết, hủy GET khi đóng, retry và HTTP 404 cho STAFF ngoài phạm vi. |
| Task 23 | Edge PASS. Sửa cùng danh mục INACTIVE, thay danh mục, retry GET và đối chiếu sau mất phản hồi PUT. |
| Task 24 | Edge PASS. Xác nhận, hủy, bấm đúp, thống kê và logout trong lúc PATCH đang chờ. |
| Task 25 | Edge PASS. Debounce, lịch sử URL, lỗi GET và phục hồi, thay query khi GET cũ đang chờ. |
| Task 26 | Edge PASS. Bộ lọc kết hợp, quyền theo role, lỗi options/statistics độc lập và lựa chọn danh mục đã mất quyền. |
| Task 27 | Edge PASS khi chạy lại. Trang, size, sort, phục hồi sau mutation và xử lý phản hồi của phiên trước. |
| Task 28 | Edge PASS. Nhập ngưỡng, kiểm tra số sai, đọc theo quyền và các ca hồi quy phân trang. |

[Lượt regression đầu và schema](../build/qa/phase3-audit-20261229-223036/) · [Lượt chạy lại Task 20 và 21](../build/qa/phase3-audit-20261229-224625/) · [Lượt chạy lại Task 27](../build/qa/phase3-audit-20261229-224803/) · [Fresh V1–V7](../build/qa/task28-fresh-d423e0858afa/flyway.log) · [Replay V6→V7](../build/qa/task28-fresh-f2bbe42edad4/flyway.log)

Lượt bổ sung ghi 22 phép kiểm tra HTTP về phiên thiếu, bearer không hợp lệ, quyền STAFF và origin CORS. [Bằng chứng HTTP và hiệu năng](../build/qa/phase3-metrics-ba57ae33b25a/phase3-metrics.json). [Bằng chứng phiên Edge](../build/qa/phase3-metrics-ba57ae33b25a/phase3-session-evidence.json) xác nhận PUT đã commit vẫn cập nhật MySQL dù response đến sau logout. POST bị giữ trước khi gửi nhận 401 từ token ADMIN đã bị thu hồi. Phiên STAFF vẫn có hiệu lực và console hai vai trò sạch. Không sửa mã nghiệp vụ trong audit.

StockFlow Test kết thúc với 0 products, 0 categories, 0 users, bootstrap chưa dùng và 7 migration thành công. Cổng QA 20610, 20611 và 23328 đã nhả. Development khởi động lại bằng `stockflow_app` trên `stockflow_mini` và fingerprint dữ liệu khớp. Backend cổng 8080 có PID 17464 và Health UP. Frontend cổng 5173 có PID 26428. Login, ADMIN Products và STAFF Products trả HTTP 200. Đã mở Edge và xác minh cửa sổ StockFlow Mini. Tab đang chọn chưa được xác minh.

[Workspace và Git diff summary](../build/qa/phase3-audit-20261229-223036/workspace-review.txt). HEAD `0989174`, có 17 file tracked sửa và 55 đường dẫn untracked trong toàn bộ working tree Phase 3. Không có mục staged. `git diff --check` đạt.

**Kết luận — CONDITIONAL GO.** Chưa phát hiện P0/P1 trong phạm vi đã thử. Task 20–28 đã qua lượt chạy lại tương ứng. Người dùng còn bước nghiệm thu thủ công. Độ trễ production, kiểm thử ngoài viewport chính và toàn bộ thao tác Profile/đổi mật khẩu trên Edge chưa được xác minh trong lượt này.

Checklist nghiệm thu thủ công nằm ở [phase-3-acceptance.md](phase-3-acceptance.md).
