# Task 18 — Ngừng sử dụng và kích hoạt lại danh mục

## Luồng dữ liệu

```mermaid
flowchart LR
  A[Nút trạng thái] --> B[Hộp thoại xác nhận]
  B --> C[categoryApi và Axios PATCH]
  C --> D[Spring Security]
  D --> E[CategoryController]
  E --> F[CategoryService và khóa dòng]
  F --> G[MySQL categories]
  G --> H[CategoryResponse]
  H --> I[Tải lại GET và tính bộ đếm]
```

Hard delete xóa dòng. Soft delete thường đánh dấu dòng đã xóa, ví dụ bằng `deleted_at`. StockFlow lưu một trạng thái sử dụng có thể đảo ngược trong cột `status` của V5. ADMIN vẫn tìm thấy dòng INACTIVE và kích hoạt lại được. Giữ unique index bảo đảm mã và tên vẫn thuộc danh mục cũ. Khi bổ sung sản phẩm, danh mục INACTIVE sẽ bị loại khỏi lựa chọn cho sản phẩm mới và quan hệ đã tồn tại được giữ.

PUT hiện cập nhật nội dung danh mục. PATCH chỉ thay trạng thái. `@PatchMapping` chọn phương thức HTTP và đường dẫn. DTO nhận `JsonNode` để kiểm tra kiểu dữ liệu JSON thật rồi mới chuyển chuỗi chính xác sang enum. `@JsonAnySetter` từ chối các trường ngoài hợp đồng. Spring Security kiểm tra ADMIN ở backend, còn truy vấn GET của STAFF lọc ACTIVE trước khi trả dữ liệu.

Trạng thái đích tường minh giúp request có tính idempotent. Hai lần yêu cầu INACTIVE liên tiếp cho cùng kết quả và lần thứ hai giữ nguyên `updatedAt`. Endpoint toggle sẽ đảo lần thứ hai nếu người dùng gửi lại sau khi mất phản hồi. `@Transactional` giữ khóa `PESSIMISTIC_WRITE` đến cuối transaction. PUT và PATCH dùng cùng khóa, nên lần ghi sau đọc trạng thái mới nhất và giữ các trường đã được thao tác trước cập nhật. Hibernate dirty checking nhận ra entity đã thay đổi và `flush()` gửi SQL. Nếu thao tác ghi phát sinh lỗi, transaction rollback.

`useState` lưu dòng đang xác nhận, phản hồi và trạng thái loading. `useRef` chặn xác nhận lặp ngay trong cùng lượt sự kiện. `useEffect` đánh dấu thời điểm modal bị tháo và hủy lượt tải danh sách cũ. Modal Ant Design hiển thị mã và tên trước khi gọi API. Khi mất phản hồi, người dùng tải lại danh sách để xác định kết quả. Sau khi nhận 200, nút thử lại ở lỗi tải danh sách chỉ gửi GET. Màn hình đối chiếu token hiện hành trước khi hiển thị phản hồi.

## Chạy kiểm thử

Nạp cấu hình bên ngoài repo trong cùng tiến trình PowerShell. Kiểm tra URL Test trỏ vào `stockflow_mini_test` trước khi chạy Gradle.

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
powershell.exe -NoProfile -File scripts/qa/run-category-status-browser.ps1
```

Browser QA dùng Edge headless ở 1366 × 768 và cổng local 20610–20611, với tài khoản và danh mục sinh riêng trong MySQL Test. Script gỡ đúng fixture của lượt chạy. Hãy chạy riêng với Gradle test vì cả hai dùng cùng schema. Ảnh và log sinh trong `build/qa/`. Hai script chạy lại được từ `scripts/qa/`.

| Test ID | Kỳ vọng | Kết quả thực tế | Trạng thái | Bằng chứng |
| --- | --- | --- | --- | --- |
| CAT-STATUS-01–06, 08–29 | Hai chiều trả 200, bảo vệ trường dữ liệu, lọc theo vai trò và từ chối request sai | Đúng mã HTTP và dữ liệu. Bản ghi thử giữ số lượng 1 → 1 qua hai chiều | PASS | `LoginIntegrationTest` |
| CAT-STATUS-30–34, 36–38 | Giữ unique, tuần tự hóa ghi, bảo toàn trường khi chạy PUT/PATCH, giữ sort và V5 | Test cạnh tranh hoàn tất và Flyway dùng các migration hiện có | PASS | `LoginIntegrationTest` và `build/test-results/test/` |
| CAT-STATUS-35 | Lỗi khóa MySQL trả lỗi an toàn và giữ hàng ban đầu | Hết thời gian chờ trả 500 `SERVER_ERROR`. Hàng giữ nguyên và PATCH thực hiện được sau khi nhả khóa | PASS | `categoryStatusDatabaseLockTimeoutReturnsSafeErrorWithoutChangingRow` |
| CAT-STATUS-40 | Chạy lại bộ test backend | 52 test chạy, 0 lỗi, 0 bỏ qua | PASS | `build/reports/tests/test/index.html` |
| Backend build và frontend lint/build | Chạy hết các lệnh | `compileJava test build`, `npm run lint` và `npm run build` hoàn tất. Vite cảnh báo kích thước bundle lớn hơn 500 kB | PASS | Đầu ra Gradle và npm |
| FE-STATUS-01–02, 04–15, 18, 22–23, 26 | Chuyển trạng thái qua xác nhận, xử lý lỗi mạng, tải lại từ backend | Edge thực hiện luồng ADMIN và thử lại GET sau lỗi tải danh sách | PASS | `scripts/qa/category-status-browser.mjs` và ảnh trong `build/qa/` |
| FE-STATUS-03, 16–17, 27–28, 30 | Ẩn thao tác với STAFF, vẫn mở được modal thêm/sửa, ẩn/hiện bản ghi sau chuyển trạng thái | Edge dùng STAFF đã được phê duyệt trên Test để kiểm tra danh sách. Hai modal cũ mở và hủy được | PASS | `scripts/qa/category-status-browser.mjs` |
| CAT-STATUS-38–39 | Giữ schema và phạm vi dữ liệu | MySQL 8.0.45 Test có Flyway V1–V5 thành công. Sau khi dọn fixture còn 0 danh mục và cờ bootstrap trở lại 0. Lệnh ghi chỉ chạy trên Test | PASS | Truy vấn MySQL Test sau QA |
| FE-STATUS-24–25 | Phát hiện mất phản hồi sau khi MySQL lưu và bỏ qua phản hồi cũ sau logout | Edge xác nhận GET đọc lại dữ liệu đã lưu. Phản hồi PATCH giữ ở tầng mạng đến sau khi đăng nhập STAFF, phiên STAFF vẫn hoạt động | PASS | `scripts/qa/category-status-browser.mjs`, lượt `build/qa/task18-f7a113545ff0/` |
| FE-STATUS-19–21, 29 | Tiêm lần lượt JWT hết hạn, 403 và 404 trên trình duyệt, kiểm tra sort nhiều dòng qua UI | Mã lỗi và thứ tự có kiểm thử API. Chưa chạy các biến thể này trong Edge | NOT VERIFIED | Phạm vi hiện tại của Browser QA |

## Bài tập Postman

1. Trỏ ứng dụng vào MySQL Test. Đăng nhập ADMIN và STAFF bằng tài khoản test, lưu token riêng trong môi trường Postman cục bộ.
2. Dùng ADMIN gửi `POST /api/v1/categories` với mã chưa sử dụng rồi gọi GET để lấy ID.
3. Gửi PATCH đến `/api/v1/categories/{{categoryId}}/status` với `{"status":"INACTIVE"}`. Ghi lại `updatedAt`. Kiểm tra GET của ADMIN vẫn thấy dòng và GET của STAFF đã lọc dòng đó.
4. Gửi lại INACTIVE và so sánh `updatedAt`. Thử POST mã cũ với tên mới và kiểm tra 409.
5. Gửi PATCH ACTIVE bằng ADMIN và kiểm tra GET STAFF thấy lại dòng. Gửi PATCH bằng STAFF, kiểm tra 403 rồi gọi GET với cùng phiên để kiểm tra vẫn đọc được.

## Câu hỏi ôn tập

1. Vì sao mã danh mục INACTIVE vẫn phải giữ ràng buộc unique?
2. Điều gì xảy ra với `updatedAt` khi gửi hai PATCH INACTIVE liên tiếp?
3. PUT và PATCH cùng dùng khóa dòng để bảo vệ những trường nào?
4. Vì sao ẩn nút trên giao diện STAFF vẫn cần kiểm tra quyền Spring Security?
5. Sau khi PATCH trả 200 nhưng GET gặp lỗi, nút thử lại cần gửi request nào?
