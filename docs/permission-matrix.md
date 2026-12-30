# Ma trận quyền StockFlow Mini

| Quyền | ADMIN | STAFF | Trạng thái |
| --- | --- | --- | --- |
| AUTHENTICATED · GET /api/v1/auth/me | Có | Có | Đã áp dụng ở API |
| PROFILE_READ_SELF, PROFILE_UPDATE_SELF · GET/PUT /api/v1/users/me | Có | Có | Đã áp dụng ở API và route hồ sơ |
| PASSWORD_CHANGE_SELF · POST /api/v1/auth/change-password | Có | Có | Đã áp dụng ở API và route đổi mật khẩu |
| ADMIN_DASHBOARD_VIEW · /admin/dashboard | Có | — | Đã áp dụng ở React |
| STAFF_DASHBOARD_VIEW · /staff/dashboard | — | Có | Đã áp dụng ở React |
| PRODUCT_READ · GET /api/v1/products | ACTIVE và INACTIVE | ACTIVE | Đã triển khai. Hai vai trò đọc giá nhập tham chiếu và giá bán trong danh sách được phép xem. |
| SUPPLIER_READ · GET /api/v1/suppliers | Tìm, lọc và phân trang cả hai trạng thái | Chỉ ACTIVE, yêu cầu INACTIVE trả 403 | Lọc theo vai trò tại MySQL |
| SUPPLIER_STATISTICS · GET /api/v1/suppliers/statistics | Tổng, ACTIVE và INACTIVE | Tổng ACTIVE và ACTIVE | STAFF không nhận trường inactive |
| SUPPLIER_CREATE · POST /api/v1/suppliers | Có | — | Chỉ ADMIN đang hoạt động được tạo |
| SUPPLIER_DETAIL · GET /api/v1/suppliers/{id} | ACTIVE và INACTIVE | Chỉ ACTIVE | Ngoài phạm vi hoặc ID không tồn tại cùng trả 404 |
| SUPPLIER_UPDATE · PUT /api/v1/suppliers/{id} | ACTIVE và INACTIVE | — | Chỉ chỉnh trường editable |
| SUPPLIER_STATUS · PATCH /api/v1/suppliers/{id}/status | Có | — | Target ACTIVE hoặc INACTIVE, giữ mã |
| CATEGORY_READ · GET /api/v1/categories | Tìm, lọc và phân trang cả hai trạng thái | Tìm và phân trang ACTIVE, yêu cầu INACTIVE trả 403 | Scope áp dụng cho content và metadata |
| CATEGORY_STATISTICS · GET /api/v1/categories/statistics | Tổng, ACTIVE, INACTIVE | Tổng ACTIVE | Không có trường inactive cho STAFF |
| CATEGORY_CREATE · POST /api/v1/categories | Có | — | Đã áp dụng ở API và modal |
| CATEGORY_UPDATE · PUT /api/v1/categories/{id} | Có | — | Đã áp dụng ở API và modal |
| CATEGORY_STATUS_UPDATE · PATCH /api/v1/categories/{id}/status | Có | — | ADMIN xác nhận trong modal |
| PRODUCT_CREATE · POST /api/v1/products | Có | — | Đã triển khai. Chỉ chọn được danh mục ACTIVE. |
| PRODUCT_DETAIL · GET /api/v1/products/{id} | ACTIVE và INACTIVE | ACTIVE | Sản phẩm ngoài phạm vi STAFF trả cùng lỗi 404 như ID không tồn tại. |
| PRODUCT_UPDATE · PUT /api/v1/products/{id} | Có | — | Đã triển khai cho sản phẩm ACTIVE và INACTIVE. |
| PRODUCT_STATUS · PATCH /api/v1/products/{id}/status | Có | — | Đã triển khai, nhận ACTIVE hoặc INACTIVE. |
| CATEGORY_DELETE | — | — | Endpoint DELETE bị từ chối |
| SUPPLIER_MANAGE | Có | — | Dự kiến |
| INBOUND_READ, INBOUND_CREATE, INBOUND_CONFIRM | Có | Có | Dự kiến |
| OUTBOUND_READ, OUTBOUND_CREATE, OUTBOUND_CONFIRM | Có | Có | Dự kiến |
| INBOUND_UPDATE_DRAFT, INBOUND_CANCEL_DRAFT | Có | Có điều kiện | Dự kiến |
| OUTBOUND_UPDATE_DRAFT, OUTBOUND_CANCEL_DRAFT | Có | Có điều kiện | Dự kiến |
| INVENTORY_READ, INVENTORY_ALERT_VIEW | Có | Có | Dự kiến |
| INVENTORY_ADJUST | Có | — | Dự kiến |
| STOCK_MOVEMENT_REPORT_VIEW | Có | Có | Dự kiến |
| REVENUE_REPORT_VIEW | Có | — | Dự kiến |
| STAFF_ACCOUNT_READ · GET danh sách và chi tiết | Có | — | Đã áp dụng ở API và route /admin/accounts |
| STAFF_ACCOUNT_APPROVE, STAFF_ACCOUNT_REJECT | Có | — | Đã áp dụng ở API PATCH |
| STAFF_ACCOUNT_LOCK, STAFF_ACCOUNT_UNLOCK | Có | — | Đã áp dụng ở API PATCH |
| EMPLOYEE_MANAGE, SYSTEM_SETTINGS_MANAGE | Có | — | Dự kiến |
| LOGOUT · POST /api/v1/auth/logout | Có | Có | Đã áp dụng ở API và DashboardLayout |

Mọi quyền API trong bảng yêu cầu tài khoản ACTIVE và JWT hợp lệ. Quyền sửa hoặc hủy phiếu nháp của STAFF sẽ kiểm tra sở hữu và trạng thái khi triển khai module. Quyền ADMIN cũng chịu quy tắc nghiệp vụ từng module.

API công khai gồm `GET /api/v1/health`, `POST /api/v1/auth/login` và `POST /api/v1/auth/register`. Khởi tạo ADMIN chạy qua CLI nội bộ. Khi thêm API, khai báo rõ phương thức, đường dẫn và role trong cấu hình Spring Security rồi kiểm thử cả hai role.
## Tìm kiếm và thống kê sản phẩm

| Thao tác | ADMIN | STAFF |
| --- | --- | --- |
| Tìm theo mã hoặc tên | ACTIVE và INACTIVE | ACTIVE, kể cả khi danh mục INACTIVE |
| Đọc thống kê sản phẩm | total, active, inactive | total và active đều là số ACTIVE |
| Lọc theo danh mục | Sản phẩm trong danh mục được chọn | Chỉ sản phẩm ACTIVE trong danh mục được chọn |
| Lọc trạng thái INACTIVE | Có quyền | 403, giữ phiên đăng nhập |
| Danh mục cho bộ lọc | Toàn bộ với ID, tên và trạng thái | Danh mục ACTIVE và danh mục có sản phẩm ACTIVE, chỉ ID và tên |
| Phân trang và sắp xếp | Tổng sau khi áp dụng bộ lọc | Tổng sau khi áp dụng phạm vi ACTIVE và bộ lọc |
| Kiểm tra chính xác mã cho luồng POST | Có quyền | 403 |
| Đọc ngưỡng tồn tối thiểu | Sản phẩm ACTIVE và INACTIVE | Sản phẩm ACTIVE trong phạm vi hiện có |
| Đặt hoặc sửa ngưỡng qua POST/PUT | Có quyền | 403 |

## Danh sách và thống kê nhân viên

| Thao tác | ADMIN | STAFF |
| --- | --- | --- |
| Mở `/admin/accounts` | Có quyền | Chuyển về dashboard STAFF khi đã đăng nhập |
| `GET /api/v1/admin/staff-accounts` | Đọc STAFF với bốn trạng thái | 403 |
| `GET /api/v1/admin/staff-accounts/statistics` | Đếm toàn bộ STAFF | 403 |
| Phê duyệt, từ chối, khóa, mở khóa | Theo trạng thái STAFF hiện hành | 403 |
| `POST /api/v1/admin/staff-accounts` | Tạo STAFF ACTIVE | 403 |
| `GET`, `PUT /api/v1/admin/staff-accounts/{id}` | Đọc hoặc sửa thông tin cá nhân của STAFF | 403 |
| `PATCH /api/v1/admin/staff-accounts/{id}/lock`, `/unlock` | Khóa STAFF ACTIVE hoặc mở khóa STAFF LOCKED | 403 |

Tìm kiếm, lọc và phân trang nhân viên dùng quyền ADMIN của GET danh sách hiện tại.
