# Task 22 — Chi tiết sản phẩm

ADMIN xem ACTIVE và INACTIVE. STAFF chỉ xem ACTIVE. Cả ID ngoài phạm vi STAFF và ID hợp lệ không tồn tại trả cùng phản hồi 404 `PRODUCT_NOT_FOUND`. Sản phẩm ACTIVE thuộc danh mục INACTIVE vẫn đọc được. DTO chỉ trả ID và tên danh mục liên quan. V6 đáp ứng truy vấn theo PK và giữ toàn bộ dữ liệu đã có.

```mermaid
flowchart LR
    A[Nút Xem chi tiết] --> B[ProductDetailModal]
    B --> C[Axios GET theo ID]
    C --> D[JWT và phân quyền]
    D --> E[Service xác định trạng thái được xem]
    E --> F[MySQL fetch join Product và Category]
    F --> G[ProductResponse]
    G --> H[Descriptions chỉ đọc]
```

| File | Thay đổi |
| --- | --- |
| `ProductRepository.java`, `ProductService.java`, `ProductController.java` | Thêm GET chi tiết theo PK và scope trạng thái, fetch join Category, transaction read-only và validation ID. |
| `ProductNotFound.java`, `RegistrationErrors.java` | Chuẩn hóa lỗi thiếu hoặc ngoài phạm vi. |
| `SecurityConfig.java`, `ApiCorsConfig.java` | Mở GET theo mẫu ID cho hai vai trò và hỗ trợ preflight. |
| `ProductDetailModal.tsx`, `ProductPage.tsx`, `productApi.ts`, `productFormatting.ts` | Nút, API, modal, formatter VND chung, retry và xử lý request cũ. |
| `LoginIntegrationTest.java`, `scripts/qa/`, `docs/` | Kiểm thử và tài liệu. |

Controller bind ID vào biến Long và kiểm tra dương. Security gắn principal trước khi gọi Service. Query SELECT có điều kiện ID và status trong cùng WHERE, vì vậy STAFF không thể suy ra sản phẩm INACTIVE từ lỗi. Fetch join tải Category trong lệnh đọc; ProductResponse ánh xạ trước khi transaction kết thúc. Không cần khóa pessimistic cho GET chi tiết vì API đọc dữ liệu.

React chỉ lấy ID từ bảng. Mỗi lần mở tạo modal mới, nên không dùng dữ liệu cũ thay cho GET. `useEffect` hủy Axios bằng AbortController khi modal unmount. Callback còn đối chiếu token để loại phản hồi của phiên cũ. Nút retry chỉ GET lại ID. Ngày giờ giữ mốc UTC của các timestamps Backend. Formatter VND dùng chung với bảng.

Ở viewport 1366 × 768, bảng cuộn trong Card và cột Thao tác ghim bên phải. Điều này giữ nút xem chi tiết truy cập được khi tổng chiều rộng cột lớn hơn vùng nội dung.

Task 23 có thể tái sử dụng API đọc để điền dữ liệu tươi và reuse ProductResponse. Luồng đọc không mở quyền ghi.

## Bài tập Postman trên Test

Đăng nhập ADMIN trên Test và lấy ID từ GET danh sách. Đọc chi tiết một dòng ACTIVE và một dòng INACTIVE. Đăng nhập STAFF, đọc ID ACTIVE rồi thử ID INACTIVE và ID hợp lệ chưa dùng. So sánh body 404 và thử bỏ JWT để kiểm tra 401. Dùng fixture Test rồi dọn đúng các bản ghi thử.

## Câu hỏi ôn tập

1. Vì sao phải áp dụng điều kiện ACTIVE ngay trong database query?
2. Vì sao 404 của ID INACTIVE và ID không tồn tại phải giống nhau cho STAFF?
3. Fetch join giúp gì khi transaction đọc đã đóng?
4. Vì sao modal cần GET chi tiết riêng dù bảng đã có tên và giá?
5. Khi đóng modal hoặc đổi tài khoản, AbortController và đối chiếu token giải quyết những vấn đề nào?

## Kết quả

| Nhóm | Bằng chứng thực tế |
| --- | --- |
| Gradle | Compile, test và build qua. 63 test, 0 lỗi, 0 bỏ qua. |
| GET chi tiết | MySQL Test xác nhận quyền hai vai trò, lỗi 404 giống nhau, ID không hợp lệ, JWT vô hiệu, dữ liệu Unicode, giá thập phân và giá biên, GET không ghi. Truy vấn có 1 lần thực thi JPQL, 0 lượt fetch riêng Category. Khóa bảng gây lỗi đọc trả 500 chung. |
| Frontend | Lint và build qua. Cảnh báo bundle Vite vượt 500 kB còn hiện hữu. |
| Edge | Mở chi tiết ADMIN/STAFF, 404 từ dòng STAFF đã cũ, loading, đóng hủy request, retry GET, dữ liệu mới từ MySQL, phiên hết hạn, logout lúc GET vẫn chờ và viewport không cuộn ngang toàn trang. |
| REG-CREATE-01 | Tạo 22 danh mục Test, tải trang sau và tạo với danh mục ngoài trang đầu. |
| REG-CREATE-02 | Danh mục đang chọn bị ngừng qua PATCH thật. POST bị từ chối, form giữ tên, tải lại danh mục ACTIVE và MySQL không có sản phẩm ghi dở. |
| REG-CREATE-03 | POST trả 201, GET bị chặn ở tầng mạng. Thử lại chỉ gửi GET, MySQL có một dòng theo mã. |
| REG-CREATE-04 | Giữ phản hồi POST sau commit, đổi từ ADMIN sang STAFF và thả phản hồi cũ. STAFF giữ phiên, không nhận thông báo tạo của ADMIN. Dòng đã commit được đối chiếu trên MySQL Test. |

[ADMIN xem dữ liệu mới](../build/qa/task22-3ed3ca9dda6c/detail-admin-fresh.png) · [ADMIN xem INACTIVE](../build/qa/task22-3ed3ca9dda6c/detail-admin-inactive.png) · [STAFF xem ACTIVE](../build/qa/task22-3ed3ca9dda6c/detail-staff-active.png) · [STAFF nhận 404](../build/qa/task22-3ed3ca9dda6c/detail-staff-404.png) · [Bằng chứng Edge](../build/qa/task22-3ed3ca9dda6c/task22-evidence.json).

Development vẫn dùng `stockflow_mini` với Flyway V6. Dấu đối chiếu tài khoản, vai trò, bootstrap, danh mục, sản phẩm và Flyway history khớp trước và sau restart. Backend PID 15776 trên cổng 8080. Frontend PID 23700 trên cổng 5173. Health trả UP, GET chi tiết ẩn danh trả 401 và CORS GET theo ID qua.

[Đăng nhập](http://127.0.0.1:5173/login) · [Sản phẩm ADMIN](http://127.0.0.1:5173/admin/products) · [Sản phẩm STAFF](http://127.0.0.1:5173/staff/products).

HEAD `0989174`. Commit đề xuất `feat(product): implement fullstack product detail`.
