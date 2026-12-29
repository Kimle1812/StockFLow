# Task 15 — Hiển thị danh sách danh mục

Tài liệu này ghi nhận hợp đồng ban đầu. Từ Task 19, GET danh mục trả `content` và metadata phân trang. Xem [API hiện hành](api-specification.md).

## Phạm vi và thiết kế

Phase 1 audit ở trạng thái CONDITIONAL GO cho local. Không có P0/P1 ảnh hưởng đến Task 15. Task này chỉ cấp quyền GET. ADMIN xem cả ACTIVE và INACTIVE, STAFF chỉ nhận ACTIVE từ database. Cả hai route dùng chung CategoryPage và DashboardLayout.

- [Business Rules](business-rules.md) và [ma trận quyền](permission-matrix.md).
- [Cấu trúc bảng và ERD](database-design.md).
- [Hợp đồng API](api-specification.md) và [kiến trúc](system-architecture.md).

## Luồng code

```mermaid
flowchart LR
    U[CategoryPage] --> A[categoryApi và Axios]
    A --> S[Spring Security]
    S --> C[CategoryController]
    C --> V[CategoryService]
    V --> R[CategoryRepository]
    R --> D[MySQL]
    V --> DTO[CategoryResponse]
    DTO --> T[Ant Design Table]
```

V5 tạo bảng categories. Primary key BIGINT tự tăng là khóa kỹ thuật giống bảng users, còn unique constraints giữ mã và tên nghiệp vụ duy nhất. NULL thể hiện chưa nhập mô tả. EnumType.STRING lưu tên trạng thái, nên việc đổi thứ tự enum không làm đổi ý nghĩa dữ liệu.

`@Entity` đưa Category vào JPA, `@Table` chọn bảng, `@Id` xác định khóa và `@GeneratedValue(IDENTITY)` giao sinh ID cho MySQL. JpaRepository cung cấp các thao tác chuẩn như findAll và findById. Derived query findByStatus để Spring Data suy ra điều kiện từ tên phương thức. Service quyết định role và thứ tự; Controller chỉ chuyển principal đã xác thực, DTO quyết định trường JSON. `@Transactional(readOnly = true)` đánh dấu giao dịch đọc để Hibernate có thể tối ưu, còn quyền HTTP và logic service bảo đảm phạm vi chỉ đọc.

Axios tái sử dụng Bearer hiện có. CategoryPage dùng useState để lưu kết quả và số lần thử lại. useEffect gọi GET khi phiên hoặc lần thử thay đổi. AbortController hủy request khi rời trang, so token trước khi áp dụng kết quả để lọc response cũ. Ant Design dùng rowKey=id để theo dõi hàng qua cập nhật. Skeleton chờ phản hồi, empty chỉ xuất hiện sau HTTP 200 mảng rỗng, lỗi có nút Thử lại.

## Mở rộng sau Task 15

Task 16–19 tái sử dụng V5, entity, enum, repository, service, controller, DTO trả về, API client, CategoryPage và guard. Bổ sung request/validation và quyền ghi theo từng task. Tìm kiếm và phân trang có thể thay kiểu trả về khi hợp đồng Task 19 được xác nhận.

## Bài tập Postman

Dùng tài khoản trên schema Test. Gọi `POST /api/v1/auth/login` lần lượt bằng ADMIN và STAFF, giữ JWT trong biến Postman tạm rồi gọi GET `/api/v1/categories` với mỗi JWT. Chuẩn bị một danh mục ACTIVE và một INACTIVE trong Test để thấy khác biệt. Bỏ Authorization và kiểm tra HTTP 401. Dọn fixture thử sau khi làm xong.

## Kiểm thử

| ID | Kỳ vọng | Kết quả | Bằng chứng |
| --- | --- | --- | --- |
| CAT-DB-01–08 | V5, identity, unique, CHECK, NULL và Unicode | PASS trên MySQL Test | Flyway history, SHOW CREATE TABLE, LoginIntegrationTest |
| CAT-DB-09–10 | V5 bảo toàn dữ liệu Phase 1, không seed | PASS trên Development | So sánh snapshot trước/sau: 2 users, 2 roles và bootstrap giữ nguyên, categories có 0 hàng |
| CAT-01–06, 13–18 | Lọc role, mảng rỗng, sắp xếp, DTO và đọc không ghi | PASS | LoginIntegrationTest chạy HTTP thật với fixture Test |
| CAT-07–12, 19 | Từ chối phiên không hợp lệ và phương thức ghi | PASS | LoginIntegrationTest, ChangePasswordIntegrationTest |
| CAT-20 | Timeout khóa bảng trả lỗi chung | PASS | Request thật trong MySQL Test, HTTP 500 SERVER_ERROR |
| CAT-21 | Regression Phase 1 | PASS | 40/40 test method trong build/reports/tests/test/index.html |
| FE-CAT-01–08, 16–19 | Menu hai role, skeleton, dữ liệu/nhãn/NULL đúng và bố cục | PASS | Edge 1366 × 768. ADMIN thấy 23 dòng, STAFF thấy 22 ACTIVE ngay trong response thật. Không có phân trang hay thao tác ghi. |
| FE-CAT-09–15 | Empty, lỗi, retry, guard, reload và response cũ | PASS | Edge kiểm tra mảng rỗng, lỗi kết nối ở GET, mở lại mạng, URL trái role, reload, Back/Forward, JWT hết hạn và logout khi GET bị giữ. |
| FE-CAT-20 | Smoke UI Phase 1 liên quan | PASS | Edge chạy đăng ký STAFF, admin duyệt, login theo role, logout và thu hồi JWT. |

Vite build/lint đạt, bundle vẫn vượt ngưỡng cảnh báo 500 kB. MySQL Test trả lỗi CHECK mã 3819, Spring JDBC bọc lỗi thành UncategorizedSQLException. Test xác nhận mã và tên ràng buộc thay vì chỉ kiểm tra tên lớp exception.

