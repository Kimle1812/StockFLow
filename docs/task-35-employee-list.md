# Task 35 — Danh sách và thống kê nhân viên

## Phạm vi

ADMIN mở mục **Nhân viên** tại `/admin/accounts`. Màn hình hiển thị danh sách STAFF theo trang, số đếm toàn cục và giữ các thao tác phê duyệt, từ chối, khóa, mở khóa hiện có. Phase 4 còn ở mức CONDITIONAL GO. Lượt audit trước có 14 ca PUT thành công, chưa xác định nguyên nhân hai timeout lịch sử và chưa xác nhận nghiệm thu thủ công.

## Database và nghiệp vụ

```mermaid
erDiagram
    ROLES ||--o{ USERS : "role_id"
    ROLES {
        bigint id PK
        varchar name UK
    }
    USERS {
        bigint id PK
        bigint role_id FK
        varchar full_name
        varchar email UK
        varchar phone
        varchar address
        varchar status
        datetime created_at
        datetime updated_at
    }
```

MySQL 8.0.45 với Flyway V8 đã có đầy đủ cột. `fk_users_role` nối tài khoản với vai trò. `uk_users_email` tránh trùng email. `uk_users_single_admin` đặt trên slot sinh tự động để giới hạn ADMIN. `ck_users_status` cho phép PENDING, ACTIVE, LOCKED, REJECTED. Điện thoại và địa chỉ nullable; điện thoại dùng varchar giữ số 0 đầu. Hai bảng này đủ cho quan hệ một nhân viên tương ứng một tài khoản STAFF nên Task 35 dùng ngay dữ liệu hiện hành.

STAFF tự đăng ký ở PENDING. ADMIN có thể phê duyệt sang ACTIVE hoặc từ chối sang REJECTED. ACTIVE có thể bị khóa thành LOCKED, sau đó mở lại thành ACTIVE. Chỉ tài khoản ACTIVE truy cập API bảo vệ. Khóa thu hồi phiên theo cơ chế token version hiện hành.

## Backend

- `StaffAccountController` định tuyến hai GET. Spring Security xác thực JWT và kiểm tra quyền ADMIN trước khi gọi controller. Xác thực xác định phiên thuộc ai, còn phân quyền quyết định phiên có được gọi API.
- `StaffAccounts.list` dùng `@Transactional(readOnly = true)`, `PageRequest` và thứ tự ID giảm dần đã có. MySQL dùng join với `roles`, áp dụng phạm vi STAFF trước tìm kiếm và phân trang. DTO giữ các field cũ, thêm thông tin hồ sơ cần cho danh sách. Nó không serialize entity hoặc lazy role.
- `StaffAccounts.statistics` gọi một aggregate `COUNT(*)` và bốn `COUNT(CASE WHEN ... THEN 1 END)` trong cùng câu SQL. COUNT bỏ qua null và trả 0 trên tập rỗng. Projection chỉ đọc số, không tải các entity người dùng. Thống kê tính toàn bộ STAFF dù bảng đang lọc.
- `EXPLAIN` truy vấn theo role và ID giảm dần trên schema Test dùng unique index tên role và index `fk_users_role`, với backward scan trong mẫu nhỏ. Tìm kiếm tên/email đang dùng `LOCATE`; kế hoạch có thể thay đổi theo dữ liệu và bộ lọc.

Xem hợp đồng trong [API Specification](api-specification.md), quyền trong [Permission Matrix](permission-matrix.md) và vòng đời trong [Business Rules](business-rules.md).

## Frontend

React Router giữ `DashboardGuard` ADMIN. `StaffAccountsPage` dùng `useAuth` lấy token, remount phần dữ liệu khi token thay đổi. `useState` quản lý bộ lọc, bảng, thống kê và modal. Hai `useEffect` tải qua Axios độc lập. Mỗi GET kiểm tra AbortSignal, request ID trong `useRef` và token trước khi cập nhật state. Interceptor so Bearer của 401 với token hiện tại. Retry từng vùng chỉ gửi GET tương ứng. Modal hiện có cập nhật danh sách và thống kê sau thao tác thành công.

Ant Design Table dùng ID cho rowKey và tính STT bằng offset trang cộng số thứ tự dòng. Các trạng thái có cả màu lẫn nhãn. Điện thoại thiếu hiển thị dấu gạch ngang, ngày lỗi cũng hiển thị trạng thái này. Loading, empty và lỗi có biểu diễn riêng.

## Kết quả kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| Backend compile, test, build | PASS. 97/97 test, 0 lỗi, 0 bỏ qua. Hai test mới đối chiếu STAFF bốn trạng thái, thống kê, snapshot dữ liệu, RBAC và CORS. |
| Hồi quy | PASS cho bộ integration suite hiện hành, gồm xác thực, profile, tài khoản, danh mục, sản phẩm và nhà cung cấp. |
| SQL | PASS. Hibernate sinh JOIN role và LIMIT cho danh sách. Thống kê dùng một SELECT aggregate. EXPLAIN nằm ở `build/qa/task35/explain.txt`. |
| Frontend | PASS cho lint, TypeScript và Vite build. Chunk JavaScript chính khoảng 1.305 kB trước gzip. |
| Edge | PASS cho 1366 × 768, bốn trạng thái, loading, empty, lỗi và retry hai vùng, mở khóa, STT 11 trên trang 2, STAFF bị chặn route, 401 ADMIN đến trễ không xóa phiên STAFF mới. Fault injection chạy riêng trên MySQL Test. |
| Development | Flyway V8, fingerprint bảy bảng khớp trước/sau. Health trả 200 và hai GET nhân viên trả 401 khi thiếu JWT. |
| Dọn dữ liệu Test | Kiểm tra trực tiếp sau lượt cuối ghi nhận 0 fixture Task 35 và bootstrap trở về trạng thái chưa sử dụng. |

Để chạy lại Edge sau build, dùng `powershell.exe -NoProfile -File scripts/qa/run-employee-browser.ps1`. Script nạp cấu hình ngoài repository, xác minh tài khoản và schema Test trước khi tạo fixture rồi dọn fixture theo tiền tố riêng của lượt chạy.

Các nhánh token xấu được kiểm tra trong bộ regression xác thực. Ma trận từng biến thể JWT trên từng endpoint nhân viên và kiểm tra thủ công bằng tài khoản Development chưa xác minh riêng. Vite vẫn cảnh báo kích thước chunk. Tìm kiếm và lọc hiện hành sẽ được audit riêng ở Task 39.

Ảnh Edge của lượt cuối nằm tại `build/qa/task35-browser-d4077b612741`. Ảnh Development nằm tại `build/qa/task35/development-login.png`.

## Thực hành Postman trên Test

1. Gọi list với JWT ADMIN, thử `page=0&size=2` rồi `page=1&size=2`. So thứ tự ID và tổng.
2. Thử bốn giá trị `status`, sau đó gọi statistics và kiểm tra tổng bằng tổng bốn nhóm.
3. Dùng JWT STAFF cho cả hai GET. Thử thêm `role=ADMIN`, kết quả kỳ vọng vẫn là 403.
4. Bỏ Authorization rồi gọi lại. Kết quả kỳ vọng là 401.
5. So `updated_at` và `token_version` trước và sau GET trong schema Test. Thử một số điện thoại có số 0 đầu và một trường null.

## Ôn tập

1. Vì sao dùng `users` thay cho bảng nhân viên thứ hai?
2. Vì sao điều kiện STAFF cần nằm trong câu SQL trước khi đếm?
3. Vì sao tổng hiển thị trong bảng có thể khác tổng trên thẻ?
4. DTO bảo vệ những trường nào? Vì sao chỉ ẩn một cột trên React là chưa đủ?
5. AbortController và request ID giải quyết những trường hợp nào khác nhau?
6. Nếu hai phiên đổi chỗ và 401 của phiên cũ đến trễ thì interceptor kiểm tra gì?
7. Vì sao STT thay đổi theo trang còn rowKey luôn là ID?
8. COUNT có điều kiện trả gì khi không có nhân viên?
9. Vì sao giữ route và các field contract hiện có khi đổi tên menu?
10. Đọc EXPLAIN thế nào để thấy index role và thứ tự ID đang được sử dụng?

Bài tập nhỏ: trong Postman, lưu hai request list và statistics rồi thử filter ACTIVE. Giải thích vì sao `total` của list có thể giảm và thẻ tổng giữ nguyên.

<details>
<summary>Đáp án ôn tập</summary>

1. Định nghĩa MVP gắn một nhân viên với tài khoản STAFF, nên profile và trạng thái có một nguồn dữ liệu.
2. SQL áp dụng phạm vi đúng ngay từ đầu cho cả content, tổng phân trang và thống kê.
3. Tổng của bảng áp dụng bộ lọc hiện tại. Thống kê tính toàn phạm vi STAFF.
4. DTO giới hạn trường ngay ở API. Ẩn cột vẫn để dữ liệu có thể xuất hiện trong response mạng nếu đã serialize.
5. AbortController hủy việc chờ request, còn request ID ngăn kết quả cũ cập nhật state trong cùng phiên. Token kiểm tra thêm ranh giới giữa hai phiên.
6. Interceptor chỉ thu hồi phiên khi Bearer của request bị lỗi khớp với token hiện tại.
7. STT mô tả vị trí hiển thị. ID mô tả danh tính ổn định của tài khoản giữa các trang.
8. COUNT trả 0 cho tập rỗng.
9. Link cũ, caller API và workflow hiện có tiếp tục dùng cùng route và dữ liệu.
10. Kiểm tra cột key và Extra. Mẫu Test dùng `fk_users_role` và báo `Backward index scan` cho danh sách ID giảm dần.

</details>
