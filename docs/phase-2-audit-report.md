# Audit Phase 2 — Quản lý danh mục

## Phạm vi và kiểm kê

HEAD `51363fd`, trên working tree có các thay đổi Task 10–19 trước audit. Đã kiểm kê cả tracked và untracked, đối chiếu file migration, package category, cấu hình Spring Security/CORS, Axios/AuthProvider/route guard, màn hình và hai modal danh mục, JUnit và script Edge. Audit này bổ sung QA và cập nhật tài liệu để phản ánh hợp đồng GET hiện tại.

Môi trường đã chạy gồm Java 17.0.12, Gradle 8.14.9, Node 22.18.0, npm 10.9.3 và MySQL 8.0.45. Backend dùng Spring Boot 3.5.16 theo dự án. Kịch bản có ghi dữ liệu chạy với `stockflow_test` trên `stockflow_mini_test`.

## Phát hiện và xử lý

| ID | Mức | Vị trí | Bằng chứng và ảnh hưởng | Xử lý | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| AUD-01 | P3 | README, business rules, system architecture | README dừng ở V4, BR-CAT-08 mô tả response mảng và kiến trúc mô tả list không phân trang. Hướng dẫn có thể làm consumer đọc sai hợp đồng. | Đồng bộ V5, DTO phân trang, quyền STAFF và endpoint thống kê. | Đã sửa |
| AUD-02 | P2 | Script Edge | Lượt Task 19 thiếu hai biến thể tranh chấp GET và chứng cứ Console theo vai trò. | Giữ phản hồi thật qua CDP, đổi trang hoặc đổi status, đối chiếu hàng hiển thị và request bị hủy. Lưu Console ở dạng mức và loại lỗi. | Đã kiểm tra |
| AUD-03 | P2 | Repository và V5 | LIKE có wildcard đầu trên mã/tên quét bảng theo EXPLAIN. Bộ dữ liệu local chưa đại diện cho production. | Ghi nợ kỹ thuật để đo khi dữ liệu lớn hơn. | Mở |
| AUD-04 | P2 | Vite build | JavaScript đầu ra khoảng 1.201 kB trước gzip, vượt ngưỡng cảnh báo 500 kB. | Ghi nợ kỹ thuật về đo bundle và tải theo route. | Mở |
| AUD-05 | P3 | Offset, thống kê, collation | Offset dịch khi có ghi xen giữa. Thống kê và danh sách là hai GET. `uong` khớp “Đồ uống”, còn `do uong` không khớp trong collation V5. | Ghi rõ phạm vi nhất quán và hành vi tìm kiếm đã đo. | Mở |

Không phát hiện P0/P1 trong phạm vi kiểm tra. Tổng kết finding là P0 0, P1 0, P2 3 và P3 2. Hai finding đã xử lý, ba finding còn mở. Thay đổi audit nằm ở mã QA và tài liệu. Không xóa file.

## Kiểm tra nghiệp vụ, API và phân quyền

- Entity giữ ID, mã và ngày tạo. POST trim mã/tên, tạo ACTIVE và dùng unique index làm lớp quyết định cuối. PUT và PATCH dùng cùng khóa dòng. Ca no-op giữ timestamp. Ghi sai hoặc hết thời gian chờ khóa giữ bản ghi cũ.
- GET trả DTO có content và metadata. JPA áp dụng điều kiện ACTIVE cho STAFF trước phần tìm kiếm, sắp xếp và count. Thống kê STAFF dùng count theo ACTIVE và bỏ trường inactive. Offset giữ giới hạn integer. JPQL bind tham số và escape wildcard.
- Spring Security chỉ cho ADMIN gửi POST, PUT và PATCH. Hai vai trò cùng được đọc trong scope tương ứng. Dữ liệu sai schema nhận lỗi 400, phiên vô hiệu 401, sai quyền 403, thiếu dòng 404, trùng unique 409 và lỗi hệ thống 500 chung. DELETE bị từ chối.
- React render tên và mô tả qua text node. Package category không ghép keyword trực tiếp vào SQL. Kiểm kê source tracked và untracked theo mẫu khóa riêng và chuỗi JWT không có kết quả. Đây là rà soát local theo mẫu, không phải chứng nhận về mọi loại secret hoặc môi trường production.
- Axios hủy GET theo AbortSignal, bỏ phản hồi cũ theo phiên và query, và chỉ dọn phiên khi 401 khớp token đã gửi. Các ca HTTP status trên Edge nhận phản hồi từ Backend thật. QA chỉnh thông tin gửi đi ở ranh giới trình duyệt trên Test.

## Kết quả regression

| Nhóm | Kết quả | Bằng chứng |
| --- | --- | --- |
| Phase 1 và Phase 2 Backend | PASS | 56 test, 0 lỗi, 0 bỏ qua. Bao gồm auth, token lỗi/hết hạn/thu hồi, LOCKED, profile, đổi mật khẩu, phân quyền, validation, concurrency, ghi lỗi, phân trang, thống kê và metadata. |
| Gradle compileJava, test, build | PASS | Chạy lại cả 7 Gradle task với `--rerun-tasks`. |
| Frontend lint và build | PASS | TypeScript, oxlint và Vite hoàn tất. Cảnh báo bundle trong AUD-04. |
| GET cũ khi đổi trang | PASS | Giữ GET trang 2, chuyển trang 3, Edge thấy STT 21 và CDP ghi nhận hủy GET cũ. |
| GET cũ khi đổi status | PASS | Giữ GET trang 2, chọn INACTIVE, Edge chỉ thấy INACTIVE và CDP ghi nhận hủy GET cũ. |
| Session race và ghi danh mục | PASS | Edge kiểm tra đổi keyword, logout khi GET đang chờ, giữ bộ lọc sau ghi và phục hồi trang sau PATCH. |
| Console ADMIN | PASS | Ba lỗi mạng dự kiến từ HTTP 401, 403, 404. Không ghi nhận cảnh báo hoặc lỗi ngoài nhóm mạng trong kịch bản. |
| Console STAFF | PASS | Không ghi nhận cảnh báo hoặc lỗi trong kịch bản. |
| UX Edge 1366 × 768 | PASS | Đối chiếu ảnh danh sách, bộ lọc, nút và trạng thái theo quyền. Nghiệm thu trực tiếp bằng tài khoản Development nằm ở [checklist](phase-2-acceptance.md). |

[Kết quả Edge](../build/qa/task19-c7f798fad52e/category-query-result.txt) · [Console đã rút gọn](../build/qa/task19-c7f798fad52e/phase-2-browser-console.json) · [Ảnh ADMIN](../build/qa/task19-c7f798fad52e/category-query-admin.png) · [Ảnh STAFF](../build/qa/task19-c7f798fad52e/category-query-staff.png) · [EXPLAIN](../build/qa/task19-c7f798fad52e/mysql-explain.txt).

## Toàn vẹn dữ liệu

Đọc dữ liệu Development trước audit và sau khi khởi động ứng dụng, trước khi mở Edge cho người dùng. Dấu đối chiếu của các dòng đã sắp xếp trong users, roles, admin_bootstrap, categories và flyway_schema_history trùng khớp.

| Mục | Trước | Sau |
| --- | ---: | ---: |
| Tài khoản | 2 | 2 |
| Vai trò | 2 | 2 |
| Cờ bootstrap consumed | 1 | 1 |
| Danh mục | 2 | 2 |
| Flyway | V1–V5 thành công | V1–V5 thành công, checksum giữ nguyên |

Schema categories giữ PK, unique code/name, CHECK trạng thái, hai index danh sách và collation V5. Lượt hạ QA xác nhận Test có 0 tài khoản, 0 danh mục, bootstrap trở về 0 và cổng 20610/20611 đã trống. Lượt regression trạng thái cuối nằm trong `build/qa/task18-624c344a957d/`.

## Web Development

| Mục | Kết quả |
| --- | --- |
| Backend | http://127.0.0.1:8080, PID lắng nghe 26768 |
| Frontend | http://127.0.0.1:5173, PID lắng nghe 916 |
| Đăng nhập | http://127.0.0.1:5173/login |
| Danh mục ADMIN | http://127.0.0.1:5173/admin/categories |
| Danh mục STAFF | http://127.0.0.1:5173/staff/categories |
| Health Check | http://127.0.0.1:8080/api/v1/health trả UP |
| Schema | Flyway xác nhận `stockflow_mini`, MySQL 8.0.45 |
| Kết nối | CORS preflight từ origin Vite đạt, module Axios do Vite phục vụ chứa đúng URL Backend |
| Trình duyệt | Đã gọi Microsoft Edge với URL đăng nhập Development |

Các route công khai và được bảo vệ đều trả SPA shell HTTP 200. Kiểm tra quyền ứng dụng sau khi đăng nhập thực hiện với tài khoản fixture trong Edge Test. Nghiệm thu trực tiếp với tài khoản Development thuộc checklist của người dùng.

## Kết luận và Git

**CONDITIONAL GO** cho local. Các giới hạn LIKE, bundle, offset và thống kê nằm trong [nợ kỹ thuật](technical-debt.md). Rà soát khả năng xử lý nội dung danh mục dựa trên parameter binding, test ký tự literal và cách React render text. Audit chưa thực hiện fuzzing bảo mật tự động hoặc kiểm thử tải production.

HEAD `51363fd`. Kiểm tra whitespace bằng `git diff --check`. Audit chỉ chỉnh QA và tài liệu, giữ các thay đổi working tree đã có. Commit đề xuất là `feat(category): complete and stabilize phase 2 category management`.
