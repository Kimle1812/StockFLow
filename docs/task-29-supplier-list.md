# Task 29 — Danh sách nhà cung cấp

Task 29 cung cấp một danh sách chỉ đọc. ADMIN xem cả ACTIVE và INACTIVE. STAFF chỉ xem ACTIVE. Các thao tác tạo, xem chi tiết, sửa, ngừng sử dụng, tìm kiếm và phân trang thuộc các task sau.

## Database và migration

`V8__create_suppliers_table.sql` tạo bảng InnoDB theo collation `utf8mb4_unicode_ci` của bảng sản phẩm.

```mermaid
erDiagram
    SUPPLIERS {
        bigint id PK
        varchar code UK
        varchar name
        varchar contact_name
        varchar phone
        varchar email
        varchar address
        varchar tax_code
        varchar description
        varchar status
        datetime created_at
        datetime updated_at
    }
```

- `code` bắt buộc và duy nhất ngay cả khi bản ghi đã INACTIVE. `name` bắt buộc, tối đa 150 ký tự và có thể trùng.
- Điện thoại và mã số thuế là VARCHAR để giữ số 0 đầu. Các trường liên hệ, địa chỉ và ghi chú có thể NULL.
- CHECK so sánh dạng nhị phân để chỉ chấp nhận đúng hai giá trị ACTIVE và INACTIVE. DEFAULT là ACTIVE.
- `(created_at DESC, id DESC)` phục vụ thứ tự danh sách ADMIN. `(status, created_at DESC, id DESC)` cho phép tìm dải ACTIVE trước khi duyệt thứ tự cần trả về. Optimizer có thể ưu tiên quét bảng khi tập dữ liệu nhỏ. Xem kế hoạch cụ thể bằng EXPLAIN.
- Bảng độc lập. Quan hệ với sản phẩm và phiếu kho chờ nghiệp vụ xác định ở giai đoạn tương ứng.

## Backend và API

`Supplier` dùng `@Entity` và `@Table` để ánh xạ bảng. `@Id` đánh dấu khóa chính, `@GeneratedValue(IDENTITY)` dùng cơ chế AUTO_INCREMENT. `@Column` khai báo độ dài và tính bắt buộc. `@Enumerated(STRING)` giữ tên trạng thái tương ứng giá trị trong DB.

`SupplierRepository` kế thừa JpaRepository. Spring Data đọc phần `ByStatus` làm điều kiện WHERE và `OrderByCreatedAtDescIdDesc` làm thứ tự sắp xếp. `SupplierService.list` nhận principal từ Spring Security, chọn truy vấn theo role và chuyển mỗi dòng sang `SupplierResponse`. DTO xác định rõ trường JSON được công khai. Transaction read-only giúp Hibernate tối ưu xử lý thay đổi trong luồng truy vấn. Quyền ghi vẫn do security policy và cấu trúc application kiểm soát.

| Thuộc tính | Giá trị |
| --- | --- |
| Endpoint | `GET /api/v1/suppliers` |
| Xác thực | Bearer JWT |
| Quyền | ADMIN và STAFF |
| Thành công | HTTP 200 và mảng JSON, kể cả `[]` |
| Dữ liệu | id, code, name, contactName, phone, email, address, taxCode, description, status, createdAt, updatedAt |
| Lỗi | 401 phiên không hợp lệ, 403 thiếu quyền, 500 lỗi hệ thống |

JWT được xác minh qua Spring Security với trạng thái tài khoản và phiên hiện hành. Các phương thức ghi và đường dẫn chi tiết dùng chính sách từ chối mặc định. Danh sách sắp xếp mới nhất trước, rồi ID giảm dần khi trùng thời điểm. Task 34 dự kiến thay mảng bằng PageResponse.

## Frontend và luồng dữ liệu

```mermaid
flowchart LR
    A[Menu Nhà cung cấp] --> B[DashboardGuard và SupplierPage]
    B --> C[supplierApi và Axios]
    C --> D[Spring Security và SupplierController]
    D --> E[SupplierService và Repository]
    E --> F[(MySQL suppliers)]
    F --> G[SupplierResponse JSON]
    G --> H[React state và Ant Design Table]
```

`Supplier` giữ kiểu dữ liệu phía React, đặc biệt phone dạng chuỗi và trường tùy chọn dạng nullable. Axios interceptor hiện có gắn JWT và chỉ vô hiệu phiên khi 401 thuộc token hiện hành. `useState` lưu kết quả và số lần thử lại. `useEffect` gọi GET khi token hoặc lần thử đổi. `useRef` giữ mã request, còn AbortController hủy request khi rời trang. Cả mã request và token đều được kiểm tra trước khi cập nhật state. Table dùng ID làm row key. Summary chỉ ra số sau khi GET thành công.

## Tự kiểm thử

Trên môi trường Test, đăng nhập ADMIN bằng Postman và gọi endpoint với Bearer token của phiên đó. Làm lại với STAFF rồi so sánh trạng thái và thứ tự. Bỏ header Authorization để kiểm tra HTTP 401. Dùng fixture nằm riêng trong Test nếu cần hai trạng thái. Kiểm tra `EXPLAIN SELECT * FROM suppliers WHERE status='ACTIVE' ORDER BY created_at DESC,id DESC` và câu ADMIN tương ứng bỏ WHERE.

Danh sách hiện trả toàn bộ các dòng trong phạm vi vai trò. Task 30 sẽ bổ sung quy trình tạo và chuẩn hóa mã, sau khi có đặc tả riêng.

## Bằng chứng migration

- MySQL 8.0.45 Test áp dụng V1–V8 trên instance trống. Lượt nâng cấp riêng từ V7 có fixture sản phẩm và danh mục cho kết quả snapshot giống nhau với tất cả bảng cũ và lịch sử V1–V7.
- Trên bảng Test trống, EXPLAIN dùng `idx_suppliers_status_created_id` cho truy vấn STAFF. Truy vấn ADMIN được optimizer thực hiện bằng quét bảng và filesort tại kích thước này.
- Integration test kiểm tra MySQL trả lỗi 3819 ở `ck_suppliers_status`, mã trùng và trường bắt buộc. Test HTTP xác nhận phạm vi theo vai trò, thứ tự, JSON nullable, Unicode, số 0 đầu và dữ liệu giữ nguyên sau GET.

## Kiểm thử tích hợp

- Backend chạy 78 test, gồm các ca hồi quy Phase 1–3. Kết quả 78 thành công, 0 lỗi, 0 bỏ qua.
- Edge dùng MySQL Test và API thật để kiểm tra menu, dữ liệu theo vai trò, số đếm, danh sách rỗng, loading, thử lại và hủy request khi rời trang. Ca lỗi mạng chặn riêng URL suppliers trong Edge rồi bỏ chặn để thử lại.
- Log Hibernate xác nhận ADMIN truy vấn suppliers theo thứ tự giảm dần. STAFF có thêm predicate `status = ?`. Truy vấn danh sách thực hiện một SELECT trên suppliers, sau bước xác thực của Spring Security.
- Lint, kiểm tra TypeScript và Vite build đã chạy. Các ca 403 và đổi sang phiên khác khi request cũ còn treo chưa chạy riêng trong Edge.

## Ôn tập

1. Vì sao Controller trả DTO?
2. Vì sao STAFF cần lọc ở SQL?
3. Vì sao code duy nhất còn name có thể trùng?
4. Trang xử lý thế nào nếu GET hoàn thành sau logout?
5. Vì sao bảng suppliers chưa liên kết với products?

<details>
<summary>Đáp án</summary>

1. DTO giữ hợp đồng API độc lập với ánh xạ Hibernate.
2. Bản ghi ngoài quyền phải được loại ngay trước khi đọc và trả về từ server.
3. Code là định danh nghiệp vụ. Hai nhà cung cấp hợp lệ có thể trùng tên.
4. Cleanup hủy request. Kiểm tra token và mã request loại bỏ kết quả đến muộn.
5. Chưa có nghiệp vụ quy định quan hệ đó. Thêm khóa ngoại lúc này sẽ tạo ràng buộc chưa cần thiết.

</details>
