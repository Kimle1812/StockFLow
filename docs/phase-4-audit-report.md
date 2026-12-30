# Phase 4 Final Audit

## Phạm vi và baseline

Task 29–34 trên HEAD `9cba29d`, nhánh `main`. Nguồn supplier và V8 nằm trong working tree trước audit. Java 17.0.12, Gradle 8.14.9, Spring Boot 3.5.16, Node 22.18.0, npm 10.9.3 và MySQL 8.0.45. Ổ C còn khoảng 13,2 GiB, ổ D khoảng 51,5 GiB lúc kiểm tra. Các lệnh chạy dùng cấu hình ngoài repository trong cùng PowerShell. Backend regression dùng `IsolatedMySql` và `stockflow_mini_test`.

## Database, transaction và SQL

- Fresh migration V1–V8 trên MySQL tạm cổng 23329 qua. Nâng V7→V8 trên instance tạm riêng qua và giữ hai fixture danh mục, sản phẩm. Truy vấn đối chiếu cũng xác nhận `users`, `roles`, `admin_bootstrap` và lịch sử V1–V7 giữ nguyên. Artifact `build/qa/phase4-migration-445cf33a39bc/schema.txt` và `build/qa/phase4-migration-062a79d8d91d/schema.txt`.
- V8 dùng InnoDB, `BIGINT AUTO_INCREMENT`, UNIQUE `code`, CHECK phân biệt chính xác ACTIVE/INACTIVE, mặc định ACTIVE, các timestamp `DATETIME(6)` và `utf8mb4_unicode_ci`. Các trường nghiệp vụ tùy chọn nullable. Bảng độc lập với sản phẩm.
- `SupplierRepository.search` dùng tham số bind, nhóm OR các trường bên dưới điều kiện trạng thái, `ESCAPE '!'` và `Pageable`. Hibernate sinh content SQL có LIMIT/OFFSET và count SQL có cùng predicate khi cần. Thứ tự `created_at DESC, id DESC` ổn định. Statistics ADMIN dùng COUNT và CASE trong cùng truy vấn, STAFF đếm ACTIVE riêng.
- `EXPLAIN` trên fixture nhỏ dùng index `idx_suppliers_status_created_id` cho lọc trạng thái. Truy vấn không lọc trạng thái có thể quét và filesort. LIKE có wildcard phía đầu cần kiểm tra các hàng trong phạm vi đã lọc. Kết quả này mô tả kế hoạch với dữ liệu thử nhỏ.
- `SupplierService.create` dựa trên UNIQUE để xử lý tranh chấp mã. PUT và PATCH cùng khóa row bằng `PESSIMISTIC_WRITE`. Bộ test xác nhận hai ghi cùng ID tuần tự, GET giữ dữ liệu đã commit, bản ghi khác không bị chặn trong kịch bản được kiểm tra, và rollback sau flush trả lại trạng thái, timestamp ban đầu.
- Fingerprint Development trước và sau lần khởi động audit khớp cho `admin_bootstrap`, `categories`, `products`, `roles`, `users`, `suppliers` và `flyway_schema_history`. Flyway V8. Backend PID 7992 cổng 8080 và Vite PID 24404 cổng 5173 ở lần khởi động kiểm tra. Health và SPA routes trả 200. GET list/statistics và PATCH không JWT trả 401. SPA 200 xác nhận phục vụ HTML.
- Đối chiếu lại sau toàn bộ Edge suites vẫn khớp fingerprint Development. `stockflow_mini_test` còn 0 fixture supplier, 0 tài khoản browser, 0 fixture category và 0 fixture product trong các nhóm kiểm tra. Xem `build/qa/phase4/cleanup.txt`.

## Kiến trúc và quyền

`SupplierController` nhận DTO và principal, `SupplierService` áp dụng business rules và transaction, entity giữ invariant về trạng thái, mã và timestamp, repository chịu JDBC qua JPA. `SupplierResponse` và page/statistics DTO giới hạn dữ liệu trả về. DTO ghi dùng Bean Validation và từ chối trường dư. `SecurityConfig` giới hạn ba GET theo ADMIN/STAFF và các phương thức ghi theo ADMIN. STAFF đọc chi tiết qua điều kiện ID và ACTIVE, thống kê STAFF bỏ trường inactive. API dùng cấu hình CORS theo origin. Guard ở React giữ route theo vai trò. Axios so Bearer đã gửi với token hiện hành trước khi xử lý 401.

`useSupplierList` giữ draft tìm kiếm tách khỏi URL đã áp dụng. Debounce, abort và request identity kiểm soát vòng đời GET. List và statistics tải độc lập. Mỗi modal sở hữu request ghi và xử lý callback theo token hiện hành. Table dùng ID nhà cung cấp làm rowKey.

## Quality gate và hồi quy

| Hạng mục | Kết quả |
| --- | --- |
| Gradle compileJava, test, build với `--rerun-tasks` | PASS. 95/95, 0 fail, 0 skipped. |
| Frontend oxlint, TypeScript và Vite | PASS. Chunk JS chính 1.302,67 kB, gzip 406,98 kB. |
| Phase 0 | PASS cho startup, health, MySQL/Flyway và cách ly test thực tế. |
| Phase 1–3 | PASS ở phạm vi bộ regression Backend vừa chạy. Bao gồm xác thực, phiên, profile, đổi mật khẩu, danh mục và sản phẩm. |
| Hồi quy Edge chọn lọc Phase 2–3 | Task 19 danh mục, Task 20 danh sách sản phẩm và Task 28 ngưỡng tồn tối thiểu đều PASS. Xem `build/qa/phase3-audit-20261230-121541/summary.json`. |
| Landing, Login, Register Development | Edge mở và lưu ảnh của cả ba trang. Các request HTML trả 200. |

## Điều tra PUT trên trang thứ hai

Fixture MySQL Test có 12 mã chung tiền tố. Sau POST, có 13 dòng với size 5, đủ ba trang. Edge mở trang 2, xác nhận STT 6, tải chi tiết dòng, sửa tên và bấm lưu. Từng lượt xác nhận PUT 200, đọc lại tên tại MySQL, kiểm tra GET sau sửa, ID dòng, STT, URL và statistics 13. Log theo dõi thời điểm bấm, request/response ID, trạng thái HTTP, query, lần kiểm tra DB và lúc table render. Timestamp đọc DB xác nhận transaction đã commit trước lần đọc đó. Nó không đo thời điểm commit nội bộ chính xác.

| Lượt | Điều kiện | Kết quả |
| --- | --- | --- |
| 1 | Mạng bình thường | PASS |
| 2 | Mạng bình thường | PASS |
| 3 | Mạng bình thường | PASS |
| 4 | Mạng bình thường | PASS |
| 5 | Mạng bình thường | PASS |
| 6 | Mạng bình thường | PASS |
| 7 | Mạng bình thường | PASS |
| 8 | Mạng bình thường | PASS |
| 9 | Mạng bình thường | PASS |
| 10 | Mạng bình thường | PASS |
| 11 | Giữ phản hồi GET 550 ms | PASS |
| 12 | Giữ phản hồi statistics 550 ms | PASS |
| 13 | Giữ PUT 200 thêm 550 ms và xác minh dòng đã commit | PASS |
| 14 | Chuyển về trang đầu khi PUT đã commit và phản hồi còn bị giữ | PASS |

Hai timeout sau PUT ở Task 34 chưa tái hiện trong audit. Lượt chuẩn bị audit đầu dừng ở bước xem chi tiết trước PUT do bộ kiểm thử chọn bản ghi thuộc trang sau. Đổi bộ chọn sang ID của dòng đang hiển thị, rồi kiểm thử lại. Lỗi bộ chọn này có bằng chứng riêng và chưa giải thích hai timeout lịch sử. Không có sửa mã ứng dụng dựa trên giả thuyết. Tổng lượt audit đã tới PUT: 14 PASS, 0 FAIL.

Xem `build/qa/task34-browser-76c54961475f/put-stability.json` và `supplier-page-two-after-put.png`. Ca GET cũ, Back/Forward, lỗi statistics độc lập, retry GET sau mất PATCH, và late PATCH 401 đều qua trong cùng lượt. Giữ hoặc làm hỏng phản hồi chỉ thực hiện bằng Edge DevTools hoặc Axios adapter test trên MySQL Test.

Trong 10 lượt mạng bình thường, thời gian từ bấm lưu đến khi các assertion về bảng và thống kê hoàn tất nằm trong khoảng 325–1.086 ms. Các lượt 11–14 lần lượt là 1.917, 1.004, 1.337 và 1.344 ms. Đây là thời gian end-to-end của harness, gồm chu kỳ chờ assertion.

Ca phiên riêng PASS. Edge giữ phản hồi PUT 200 sau khi truy vấn MySQL xác nhận tên mới đã lưu, sau đó gọi logout thật và đăng nhập STAFF. Test quan sát hủy request cũ, rồi xác nhận STAFF vẫn tải được danh sách ACTIVE và giao diện không hiển thị thông báo thành công của ADMIN. Chứng cứ ở `build/qa/task34-browser-72528122c0d5/supplier-staff-after-pending-put.png`.

## Vấn đề và xử lý

| ID | Mức | Hiện tượng | Xử lý và kiểm tra lại |
| --- | --- | --- | --- |
| QA-01 | P2, bộ kiểm thử | Bộ chọn QA xem chi tiết theo ID nằm ngoài trang hiện tại | Dùng ID từ dòng đang render, chạy lại và thu ảnh chi tiết. |
| PUT-01 | Chưa phân loại | Hai timeout lịch sử khi chờ table sau PUT | 10 lượt bình thường và bốn lượt có điều kiện đều qua. Căn nguyên lịch sử chưa xác định. |
| QA-02 | P2, bộ kiểm thử | Kịch bản đổi phiên thử tiếp tục response bằng CDP sau khi component cũ đã unmount. Edge trả lỗi ID interceptor ở lần đầu | Bổ sung quan sát hủy request trên Network và AbortSignal. Rerun PASS với dữ liệu commit và phiên STAFF mới. |
| DOC-01 | P3 | Business Rules thiếu phần nhà cung cấp | Bổ sung quy tắc hiện hành và liên kết tài liệu nghiệm thu. |
| BUILD-01 | P3 | Chunk Vite vượt 500 kB | Ghi nhận số đo thật và giữ ngưỡng hiện tại. |

## Ảnh nghiệm thu

Thư mục `build/qa/task34-browser-76c54961475f` chứa ảnh 1366 × 768 từ Edge trên MySQL Test. Các ảnh `supplier-query-admin.png` và `supplier-query-staff.png` cho thấy hai vai trò. `supplier-create.png`, `supplier-detail.png`, `supplier-edit.png`, `supplier-deactivate.png` và `supplier-reactivate.png` ghi lại các modal. Nhóm `supplier-query-*.png` có tìm kiếm, lọc, trang 2, phục hồi trang, loading, empty và lỗi statistics. `supplier-page-two-after-put.png` cho thấy đúng tên mới ở STT 6. Ảnh Landing/Login/Register của Development nằm dưới `build/qa/phase4`.

## Giới hạn

- P3. Chunk Vite vượt ngưỡng hiện có.
- LIMIT/OFFSET sâu và COUNT có chi phí đọc. Leading wildcard giới hạn khả năng dùng index để tìm theo chuỗi con. Collation hiện tại quyết định so khớp chữ hoa/thường và dấu.
- Ghi đồng thời hợp lệ cùng trường theo lần ghi cuối. Danh sách và statistics có thể thuộc hai snapshot khi có ghi đồng thời. ID kiểu JavaScript number chịu giới hạn số nguyên an toàn.
- Ảnh 1366 × 768 cho thấy số điện thoại dài có thể xuống dòng trong cell. Chi tiết vẫn hiển thị đủ số. Edge đã kiểm tra bề rộng viewport ở 1440 × 900, 1366 × 768, 1280 × 720, 1024 × 768 và 390 × 844 trong luồng STAFF. Ma trận modal và bàn phím ở từng kích thước còn cần nghiệm thu.
- Ma trận JWT lỗi theo từng endpoint supplier, từng biến thể mất phản hồi POST/PUT và đối chiếu thủ công landing/register/dashboard còn NOT VERIFIED ở mức từng tổ hợp. Phạm vi Backend regression hiện có và các ca Edge xác minh được ghi riêng.

## Kết luận

**CONDITIONAL GO.** Không phát hiện P0/P1 trong phạm vi đã xác minh. Căn nguyên của hai timeout PUT lịch sử vẫn chưa có bằng chứng, dù 14 lượt kiểm tra trang 2 và một ca đổi phiên riêng đều qua. Cần hoàn tất các mục NOT VERIFIED liên quan đến nghiệm thu và xác nhận thủ công từ chủ dự án trước Phase 5.
