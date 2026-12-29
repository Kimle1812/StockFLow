# Task 16 — Thêm danh mục

## Phạm vi và dữ liệu

Task 15 được xác nhận từ source, tài liệu, schema thực tế và regression. Task 16 tái sử dụng categories trên Flyway V5, không cần migration. MySQL Test và Development đều có V5 thành công. Development giữ 2 users, 2 roles, 0 danh mục, bootstrap consumed. Mọi fixture và thao tác POST kiểm thử chạy trên stockflow_mini_test.

[Business Rules](business-rules.md) · [Ma trận quyền](permission-matrix.md) · [API](api-specification.md) · [Database](database-design.md)

## Luồng xử lý

```mermaid
flowchart LR
    B[Nút Thêm danh mục] --> M[Modal và Form]
    M --> A[categoryApi và Axios]
    A --> S[Spring Security]
    S --> C[CategoryController và DTO]
    C --> V[CategoryService trong transaction]
    V --> R[CategoryRepository]
    R --> D[MySQL và unique index]
    V --> O[CategoryResponse và 201]
    O --> G[GET tải lại danh sách]
```

- GET đọc danh sách, POST tạo bản ghi. HTTP 201 xác nhận resource đã được tạo. CreateCategoryRequest chỉ nhận code, name, description. CategoryResponse bổ sung ID, trạng thái và timestamp do hệ thống quản lý.
- `@RequestBody` chuyển JSON thành DTO. Constructor chuẩn hóa trước `@Valid`. `@NotBlank` yêu cầu có ký tự, còn `@NotNull` chỉ kiểm tra null. `@Pattern` áp dụng bộ ký tự ASCII và độ dài mã 1–30. `@CodePointLength` giới hạn tên và mô tả theo điểm mã Unicode, tương thích VARCHAR của MySQL và bộ đếm frontend. Locale.ROOT viết hoa mã ổn định giữa các môi trường.
- Spring Security chỉ mở POST chính xác cho ADMIN. Mã role từ client không tham gia authorization. Hệ thống tự gán ACTIVE và cùng một timestamp UTC chính xác microsecond khi tạo.
- Derived query existsByCode và existsByName dùng chính collation MySQL để trả lỗi thân thiện. Khi hai request cùng vượt qua kiểm tra, unique constraint quyết định bản ghi nào được ghi. saveAndFlush yêu cầu gửi thay đổi đến MySQL trong giao dịch hiện tại; transaction vẫn chịu trách nhiệm commit/rollback. Dịch lỗi MySQL 1062 của đúng hai index thành 409 theo trường. Timeout khóa hoặc lỗi khác giữ mã 500 và không lộ SQL.
- Ant Design Form kiểm tra và giữ dữ liệu nhập. useState quản lý modal, loading, lỗi và kết quả tải. useRef khóa submit ngay trước khi React cập nhật. Modal kiểm tra token và vòng đời component trước khi cập nhật màn hình. Thành công đóng modal và gọi GET để cập nhật hàng và chỉ số. Mất phản hồi POST có thể xảy ra sau commit nên UI báo kết quả chưa xác nhận và đưa ra tải lại GET, không tự gửi lại POST.

## Kết quả

| Test ID | Kỳ vọng | Thực tế | Trạng thái và bằng chứng |
| --- | --- | --- | --- |
| CAT-CREATE-DB-01–10 | V5, ID/status/timestamp, unique, rollback và bảo toàn | V5 giữ nguyên, MySQL kiểm tra duplicate race và lock timeout; không có bản ghi khi ghi lỗi | PASS, metadata, HTTP thật và đối chiếu Test/Development |
| CAT-CREATE-01–05, 22–25 | ADMIN được ghi, STAFF/phiên lỗi bị chặn, payload có trường lạ bị từ chối | 201, 403, 401 hoặc 400 tương ứng | PASS, LoginIntegrationTest và Edge |
| CAT-CREATE-06–21 | Chuẩn hóa, validation, collation, NULL | Giới hạn 30/100/500, Unicode, mã lỗi theo field và trùng từ bản ghi INACTIVE | PASS, LoginIntegrationTest |
| CAT-CREATE-26–30 | Đồng thời chỉ một ghi, rollback và GET phản ánh dữ liệu | Hai request nhận 201/409. Lock timeout 500 an toàn. STAFF đọc được bản ghi ACTIVE vừa tạo. | PASS, LoginIntegrationTest, Edge, báo cáo Gradle |
| FE-CREATE-01–15, 18–19, 23–24 | Form, hủy, submit, refresh, duplicate, role, reload và layout | Edge ở 1366 × 768, một POST khi bấm lặp, chỉ số cập nhật từ GET, form sạch khi mở lại | PASS |
| FE-CREATE-16–17, 20–22 | Mất mạng, JWT hết hạn, lỗi refresh và phản hồi muộn | Giữ form khi mất kết nối. JWT hết hạn về Login. GET lỗi sau 201 chỉ retry GET. POST đã commit nhưng mất phản hồi báo chưa xác nhận. | PASS, response thật được giữ/ngắt bằng DevTools |

Backend **44/44 test method**, compile/test/build thành công. Frontend build/lint thành công. Vite vẫn cảnh báo bundle vượt 500 kB. Edge không ghi nhận ngoại lệ JavaScript trong luồng kiểm tra. Dữ liệu thử và các backend/Vite do task tạo được dọn.

Ảnh Edge nằm trong thư mục kiểm thử `stockflow-category-create-d78d7241c6e64536801e2da7800d248a` ở TEMP, gồm `category-create-modal.png`, `category-create-success.png` và `category-create-staff.png`.

## Mở rộng và bài tập

Task 17–19 có thể tái sử dụng Category, CategoryStatus, CategoryRepository, CategoryService, CategoryController, CategoryResponse, API client và CategoryPage. Tiếp tục thêm quyền riêng theo method và giữ khóa unique cho sửa dữ liệu. Phần form tạo vẫn chỉ chứa trường được phép ghi của Task 16.

Trong MySQL Test, đăng nhập ADMIN, gọi POST với mã chưa dùng, rồi gọi GET để xác nhận danh mục mới. Gửi lại mã trùng có chữ thường để xem 409. Sau đó đăng nhập STAFF, gọi POST để kiểm tra 403 rồi dùng cùng phiên gọi GET để thấy danh mục vừa tạo. Dùng token trong biến Postman tạm và dọn bản ghi thử khi xong.

