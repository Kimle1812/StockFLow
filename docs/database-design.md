# Database StockFlow Mini

MySQL 8.0.45. Audit Phase 1 xác minh bốn bảng nền tảng và V1–V4. Task 15 bổ sung bảng danh mục bằng V5. MySQL kiểm tra uniqueness, khóa ngoại và trạng thái. Hibernate chạy `ddl-auto=none`.

| Bảng | Cột và kiểu chính | Ràng buộc |
| --- | --- | --- |
| roles | id BIGINT AUTO_INCREMENT, name VARCHAR(30) | PK id, UNIQUE name và (id,name) |
| users | id BIGINT AUTO_INCREMENT; full_name VARCHAR(100); email VARCHAR(254); password_hash VARCHAR(255); role_id BIGINT; status VARCHAR(20); created_at và updated_at DATETIME(6) | PK id, UNIQUE email, FK role_id → roles, CHECK trạng thái |
| users, tiếp | admin_slot TINYINT generated nullable; token_version BIGINT NOT NULL DEFAULT 0; approved_by BIGINT nullable; approved_at và rejected_at DATETIME(6) nullable; rejection_reason VARCHAR(500) nullable; phone VARCHAR(20) và address VARCHAR(255) nullable | UNIQUE admin_slot, FK approved_by → users. Giá trị generated là 1 cho ADMIN và NULL cho STAFF. |
| admin_bootstrap | id TINYINT, consumed BOOLEAN, failed_attempts INT, blocked_until DATETIME(6), admin_role_id BIGINT, admin_role_name VARCHAR(30) | PK id, CHECK id=1 và tên role ADMIN; FK (admin_role_id,admin_role_name) → roles(id,name). Hai cột đếm cũ được giữ theo lịch sử migration. |
| flyway_schema_history | installed_rank, version, description, type, script, checksum, installed_by, installed_on, execution_time, success | PK installed_rank, index success |
| categories | id BIGINT AUTO_INCREMENT, code VARCHAR(30), name VARCHAR(100), description VARCHAR(500) nullable, status VARCHAR(20) mặc định ACTIVE, created_at và updated_at DATETIME(6) | PK id, UNIQUE code/name, CHECK trạng thái khớp chính xác với enum |

`categories` dùng InnoDB và `utf8mb4_unicode_ci`. Unique so sánh không phân biệt hoa/thường và các dấu tương đương theo collation, chẳng hạn `Đồ uống` và `ĐO UONG` trùng nhau. CHECK dùng so sánh binary riêng để chỉ cho phép đúng `ACTIVE` và `INACTIVE`. Index `(created_at DESC, id DESC)` phục vụ danh sách ADMIN và index `(status, created_at DESC, id DESC)` phục vụ danh sách STAFF. V5 chỉ tạo schema, không seed danh mục.

Task 16 tái sử dụng schema V5. Hai unique index áp dụng cả khi danh mục INACTIVE. API kiểm tra trùng trước khi ghi và ánh xạ lỗi MySQL 1062 của đúng hai khóa unique sang 409 khi request đồng thời. Backend ghi cùng một mốc UTC, chính xác microsecond, cho ngày tạo và ngày cập nhật.

Task 17 tiếp tục dùng V5. ID, code, status và created_at giữ nguyên trong luồng PUT danh mục. JPA khóa theo khóa chính trong transaction và chỉ thay updated_at khi tên hoặc mô tả thay đổi. Cạnh tranh tên giữa hai ID vẫn do unique index bảo vệ. Cùng ID áp dụng last-write-wins, nên khóa dòng không phát hiện form cũ.

Task 18 tiếp tục dùng V5. PATCH khóa cùng dòng với PUT. Khi trạng thái đích khác hiện tại, thao tác lưu cập nhật status và updated_at. ID, mã, tên, mô tả và created_at được giữ. Trạng thái INACTIVE vẫn chịu hai unique index. Bảng giữ cơ chế ACTIVE/INACTIVE hiện có.

Task 19 dùng schema V5 cho truy vấn search, filter và pagination. `utf8mb4_unicode_ci` quyết định cách mã và tên được so sánh. Escape `!` giữ nghĩa literal cho `%`, `_` và `!` nhập từ UI. Trên MySQL 8.0.45 Test khi bảng rỗng, EXPLAIN truy vấn sort không lọc chọn `ALL` và filesort. Truy vấn lọc trạng thái, truy vấn kết hợp có phân trang và truy vấn count kết hợp chọn `idx_categories_status_created_id` với kiểu `ref`. Hai truy vấn LIKE có wildcard đầu trên code và name chọn `ALL`. Kế hoạch thực thi phản ánh dữ liệu và truy vấn tại thời điểm đo. V5 đã có index phục vụ sort và lọc trạng thái nên Task 19 giữ schema hiện tại.

Chạy lại cùng nhóm EXPLAIN với 54 dòng Test cho thấy sort không lọc vẫn chọn `ALL` và filesort, ước lượng 54 dòng. Lọc ACTIVE và truy vấn kết hợp search/count dùng index trạng thái, ước lượng 31 dòng. Kế hoạch không phản ánh hiệu năng ở quy mô production.

## Sản phẩm (V6)

`products` dùng InnoDB, utf8mb4_unicode_ci, timestamp DATETIME(6) và giá DECIMAL(15,2). Mã có unique index. CHECK yêu cầu trạng thái chính xác và hai mức giá không âm. Index category_id phục vụ FK RESTRICT; hai index created_at/id và status/created_at/id phục vụ hai luồng đọc.

Task 21 tái sử dụng V6. Create khóa dòng danh mục theo PK trước khi ghi sản phẩm và giữ khóa tới commit. Đổi trạng thái danh mục dùng cùng khóa. Unique code xử lý cạnh tranh kể cả khi hai request chọn hai danh mục khác nhau.

Task 22 đọc theo PK products.id, fetch join bảng categories và lọc trạng thái sản phẩm trong truy vấn theo vai trò. Schema và index V6 đáp ứng truy vấn này.

Task 24 giữ V6. PATCH khóa Product theo PK giống PUT. Mỗi lần đổi trạng thái chỉ cập nhật status và updated_at. Unique code và quan hệ category_id tiếp tục áp dụng với sản phẩm INACTIVE.

```mermaid
erDiagram
  CATEGORIES ||--o{ PRODUCTS : category_id
```

Các index nghiệp vụ hiện gồm UNIQUE email, UNIQUE admin_slot và index trên role_id, approved_by do khóa ngoại. Tìm substring trên STAFF phù hợp tập dữ liệu nhỏ, cần đo query plan khi quy mô tăng.

```mermaid
erDiagram
    ROLES ||--o{ USERS : role
    USERS o|--o{ USERS : approves
    ROLES ||--o| ADMIN_BOOTSTRAP : anchors
    USERS {
        bigint id PK
        bigint role_id FK
        bigint approved_by FK
        bigint token_version
        tinyint admin_slot UK
        varchar email UK
    }
    ROLES {
        bigint id PK
        varchar name UK
    }
    ADMIN_BOOTSTRAP {
        tinyint id PK
        bigint admin_role_id FK
        boolean consumed
    }
    FLYWAY_SCHEMA_HISTORY {
        int installed_rank PK
        varchar version
        int checksum
    }
    CATEGORIES {
        bigint id PK
        varchar code UK
        varchar name UK
        varchar status
    }
```

V1 kiểm tra kết nối, V2 tạo bảng auth, V3 bổ sung duyệt/thu hồi phiên/ràng buộc ADMIN, V4 thêm contact. Migration đã áp dụng được giữ nguyên. Khi thêm migration sau này, kiểm thử trên schema riêng trước Development. Ngày giờ nghiệp vụ được ghi theo UTC, độ chính xác microsecond.

## Tìm kiếm sản phẩm

Task 25 dùng lại products và categories của Flyway V6. Mã và tên dùng `utf8mb4_unicode_ci`. Truy vấn dùng LIKE chứa chuỗi con, giữ các index hiện tại và thứ tự `created_at DESC, id DESC`. MySQL COUNT theo status phục vụ thống kê.

Task 26 dùng `idx_products_category`, `idx_products_status_created_id` và FK hiện có làm đầu vào cho optimizer. Lọc danh mục áp dụng theo khóa ngoại của sản phẩm. Projection cho dropdown STAFF dùng EXISTS kiểm tra có sản phẩm ACTIVE, tránh lặp danh mục. Không đổi schema hay collation.

Task 27 dùng Pageable để sinh ORDER BY và giới hạn trang trong MySQL. Fetch join Category là quan hệ nhiều-một. Count query dùng cùng biểu thức lọc và quyền, không fetch join. Các sort theo tên và giá có thể cần filesort. Kiểm tra mã chính xác dùng unique index hiện có.

### Flyway V7 — Ngưỡng tồn tối thiểu

`products.minimum_stock` là INT có dấu, NOT NULL, DEFAULT 0 và CHECK `minimum_stock >= 0`. Flyway thêm cột và constraint trong một ALTER TABLE. Bản ghi hiện có nhận 0. Đối chiếu migration chỉ so các cột đã có ở V6 và xác minh cột mới riêng.
