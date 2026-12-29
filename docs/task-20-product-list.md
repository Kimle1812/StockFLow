# Task 20 — Danh sách sản phẩm

Task 20 đọc danh sách thật theo vai trò. Flyway V6 tạo products với FK RESTRICT đến categories và ba CHECK cho trạng thái và giá. Xem [schema và ERD](database-design.md), [Business Rules](business-rules.md), [quyền](permission-matrix.md) và [API](api-specification.md). Không tìm thấy SRS trong workspace quy định quyền giá riêng, nên DTO theo hợp đồng Task 20 cho hai vai trò trên danh sách được phép đọc.

## Luồng

```mermaid
flowchart LR
    P[ProductPage] --> A[productApi và Axios]
    A --> S[Spring Security và JWT]
    S --> C[ProductController]
    C --> PS[ProductService]
    PS --> R[ProductRepository]
    R --> DB[MySQL products và categories]
    DB --> D[ProductResponse]
    D --> T[Ant Design Table]
```

- **Product.java** dùng FK để DB bảo đảm mỗi sản phẩm tham chiếu một danh mục hiện hữu. `@ManyToOne` mô tả nhiều sản phẩm cùng một danh mục; `@JoinColumn` chỉ rõ cột FK. LAZY cho phép trì hoãn tải quan hệ, EAGER yêu cầu quan hệ được tải. Quan hệ không cascade vì vòng đời danh mục độc lập.
- **ProductRepository.listByVisibility** dùng `JpaRepository` và JPQL fetch join. Khi render N sản phẩm, truy cập từng quan hệ LAZY có thể tạo thêm một truy vấn cho mỗi danh mục chưa được tải. Fetch join lấy dữ liệu cần thiết trong câu SELECT sản phẩm. Điều kiện ACTIVE cho STAFF nằm trong truy vấn, không phụ thuộc query param role.
- **ProductService.list** đọc principal do Spring Security xác minh, mở transaction read-only và chuyển Entity sang DTO trước khi trả về. Entity mô tả lưu trữ, DTO giới hạn trường public và chỉ đưa ra ID, tên của danh mục liên quan. BigDecimal biểu diễn chính xác giá thập phân. DECIMAL(15,2) cho 15 chữ số tổng cộng, trong đó có 2 chữ số phần thập phân.
- **productApi.ts** gọi Axios chung để gắn JWT trên API đúng origin. **ProductPage.tsx** dùng useEffect khi phiên hoặc lượt retry đổi, AbortController hủy GET lúc rời trang, useState giữ kết quả gắn với token và lượt tải. Ant Design dùng rowKey=id để nhận biết từng dòng khi cập nhật bảng.

Task 21–28 có thể mở rộng Entity, Repository, Service, Controller, productApi và ProductPage hiện tại. Task 27 cần chuyển hợp đồng danh sách sang pagination và đánh giá lại cách tính bộ đếm. Hiện danh sách tải toàn bộ tập dữ liệu theo quyền.

## Thay đổi file

| File | Thao tác | Mục đích |
| --- | --- | --- |
| `V6__create_products_table.sql` | Tạo | Schema, FK, CHECK và index cho danh sách. |
| `product/{Product,ProductStatus,ProductRepository,ProductService,ProductController,ProductResponse}.java` | Tạo | Mapping, truy vấn và API GET. |
| `Category.java` | Sửa | Cho Product ánh xạ quan hệ và đọc ID/tên. |
| `SecurityConfig.java`, `ApiCorsConfig.java`, `RegistrationErrors.java` | Sửa | Cấp quyền GET chính xác, CORS và lỗi chung. |
| `productApi.ts`, `ProductPage.tsx` | Tạo | API client và trang danh sách dùng chung cho hai vai trò. |
| `AppRoutes.tsx`, `DashboardLayout.tsx` | Sửa | Kết nối menu và route đã có guard. |
| `LoginIntegrationTest.java`, `scripts/qa/` | Sửa và tạo | Kiểm thử MySQL thật và Edge, chỉ ghi fixture trên Test. |
| `README.md`, `docs/` | Sửa và tạo | Đồng bộ business rules, schema, kiến trúc, API và báo cáo. |

## Postman trên Test

1. Đăng nhập ADMIN Test, gửi bearer tới `GET /api/v1/products` và đọc ACTIVE/INACTIVE trên fixture.
2. Đăng nhập STAFF Test, so sánh danh sách và categoryName của sản phẩm ACTIVE.
3. Gửi lại GET khi bỏ bearer, kiểm tra 401. Chuẩn bị và dọn fixture qua SQL trên Test nếu cần dữ liệu.

## Kiểm thử backend

| Trường hợp | Kết quả thực tế |
| --- | --- |
| V6, PROD-DB-01–11 | MySQL 8.0.45 đã áp dụng V6. Test xác nhận ID tự sinh, mã trùng bị chặn, tên trùng hợp lệ, FK từ chối tham chiếu sai và xóa danh mục có sản phẩm, hai giá âm và trạng thái sai bị chặn. Tên tiếng Việt, giá 12.34 và description NULL đọc lại đúng. |
| PROD-01–24 | GET thật theo hai vai trò, kiểm tra trạng thái tài khoản, JWT, metadata cần thiết của danh mục, thứ tự, rỗng, timestamps và các method ngoài phạm vi. |
| PROD-25 | Khóa bảng từ connection riêng trong Test khiến API trả 500 chung, truy vấn hoạt động lại sau khi nhả khóa. |
| PROD-26 | Hibernate Statistics ghi nhận 1 lần thực thi truy vấn JPQL sản phẩm và 0 lượt fetch riêng Category khi trả 3 dòng có 2 danh mục. Đây là số liệu truy vấn nghiệp vụ sản phẩm, không tính lookup tài khoản để xác minh JWT. |
| Gradle và npm | 59 test backend, 0 lỗi, 0 bỏ qua. Frontend lint/build qua. Vite còn cảnh báo bundle vượt 500 kB. |

Lượt test đầu dùng sai kiểu exception wrapper cho lỗi CHECK. Lượt cuối đối chiếu mã MySQL 3819 và đúng tên từng CHECK.

## Edge 1366 × 768

ADMIN và STAFF đăng nhập và mở sản phẩm từ sidebar. Edge đối chiếu dữ liệu, giá VND, danh mục liên quan, bộ đếm theo quyền, reload, Back/Forward và guard. Lỗi mạng chủ động tạo ở lớp trình duyệt để kiểm tra loading, lỗi và thử lại GET thật. Kịch bản giữ GET rồi đăng xuất xác nhận request bị hủy; JWT hết hạn quay về Login. Bằng chứng Console chỉ ghi loại sự kiện và HTTP status.

[ADMIN](../build/qa/task20-27708857bf31/products-admin.png) · [STAFF](../build/qa/task20-27708857bf31/products-staff.png) · [Rỗng](../build/qa/task20-27708857bf31/products-empty.png) · [Lỗi truy cập API](../build/qa/task20-27708857bf31/products-error.png) · [Console](../build/qa/task20-27708857bf31/product-browser-evidence.json).

Sau khi xem ảnh, đã cân lại độ rộng cột để tránh ngắt STT và rút gọn tiêu đề mã/đơn vị. Ảnh ở trên thuộc lượt kiểm thử chức năng trước khi cân lại cột.

Regression Edge Task 19 chạy lại với cùng codebase sau Task 20. Báo cáo bao gồm truy vấn, filter, pagination, thêm/sửa/đổi trạng thái danh mục và bảo vệ phiên. [Bằng chứng](../build/qa/task19-a5a5d72d7755/category-query-result.txt).

## Development và Git

Sau khi dọn fixture, Test có 0 sản phẩm. Dấu đối chiếu toàn bộ hàng users, roles, admin_bootstrap, categories và lịch sử V1–V5 khớp trên Test và Development. V6 đã lên Development, bảng products vẫn rỗng. Health, CORS từ Vite và URL Axios truy cập Backend đúng. Hai route danh mục sản phẩm trả SPA shell HTTP 200; quyền sau đăng nhập đã xác minh trên Edge Test.

- Login http://127.0.0.1:5173/login
- ADMIN http://127.0.0.1:5173/admin/products
- STAFF http://127.0.0.1:5173/staff/products
- Health http://127.0.0.1:8080/api/v1/health
- PID lắng nghe tại thời điểm bàn giao là Backend 21140, Vite 2008.

HEAD `0989174`. Commit đề xuất `feat(product): implement fullstack product list`. Giới hạn còn lại là cảnh báo bundle Vite và chi phí tải toàn bộ danh sách khi số sản phẩm tăng. Chúng không chặn Task 21; thay đổi hợp đồng phân trang thuộc Task 27.

## Năm câu ôn tập

1. Vì sao FOREIGN KEY dùng RESTRICT?
2. LAZY và fetch join phối hợp ra sao trong luồng truy vấn này?
3. DECIMAL(15,2) có ý nghĩa gì với giá?
4. Tại sao lọc STAFF trước khi tạo DTO?
5. Khi đổi phiên, AbortController và việc đối chiếu token bảo vệ dữ liệu như thế nào?
