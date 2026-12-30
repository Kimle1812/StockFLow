# StockFlow Mini

Ứng dụng quản lý kho nhỏ. Phase 1 gồm tài khoản, phân quyền và quản lý phiên. Phase 2 bổ sung quản lý danh mục. Phase 3 có danh sách, [xem chi tiết theo vai trò](docs/task-22-product-detail.md), [tạo sản phẩm](docs/task-21-product-create.md) và [chỉnh sửa sản phẩm](docs/task-23-product-update.md). Hai thao tác ghi dành cho ADMIN. STAFF xem sản phẩm ACTIVE.

## Môi trường

Java 17, Gradle Wrapper 8.14.9, Spring Boot 3.5.16, Spring Security 6, JPA, MySQL 8.0 và Flyway. Frontend dùng Node 22, React, TypeScript, Vite, Ant Design, React Router và Axios.

```text
StockFlow/
├── src/main/java/org/example/stockflow/{auth,category,config,controller}
├── src/main/resources/db/migration/
├── src/test/java/
├── frontend/src/{api,auth,components,layouts,pages,routes,styles,theme}
├── gradle/wrapper/
└── docs/
```

## Khởi chạy local

Development dùng MySQL trên cổng 3306 với schema `stockflow_mini` và tài khoản `stockflow_app`. Test dùng `stockflow_mini_test` với tài khoản `stockflow_test`. Flyway quản lý V1–V6. Xem [Task 20](docs/task-20-product-list.md) để kiểm tra danh sách sản phẩm.

Trong PowerShell, nạp script cấu hình riêng trước mỗi lần chạy backend hoặc Gradle. Script cung cấp `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, các biến `TEST_DB_*`, `JWT_SECRET`, `JWT_EXPIRATION_SECONDS` và `GRADLE_USER_HOME`. `JWT_SECRET` là Base64 của khóa ngẫu nhiên 32 byte. Giữ file cấu hình và thông tin thật ngoài Git.

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat bootRun
```

Ở terminal khác:

```powershell
cd frontend
npm ci
npm run dev
```

Frontend mặc định gọi API ở `http://localhost:8080/api/v1`. Nếu đổi port, đặt `VITE_API_BASE_URL` cho Vite và cấu hình `STOCKFLOW_FRONTEND_ORIGINS` trên backend cho origin thực tế. Mở URL Vite in ra. Health Check ở `GET /api/v1/health`.

## Khởi tạo ADMIN

Chạy CLI một lần từ thư mục gốc trong PowerShell đã nạp cấu hình đúng database. Form công khai tạo STAFF ở trạng thái PENDING.

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
try {
    $env:ADMIN_BOOTSTRAP_FULL_NAME = Read-Host 'Họ và tên ADMIN'
    $env:ADMIN_BOOTSTRAP_EMAIL = Read-Host 'Email ADMIN'
    $inputPassword = Read-Host 'Mật khẩu ADMIN' -AsSecureString
    $env:ADMIN_BOOTSTRAP_PASSWORD = [Net.NetworkCredential]::new('', $inputPassword).Password
    .\gradlew.bat bootRun --args="--spring.main.web-application-type=none --stockflow.admin-bootstrap.enabled=true"
} finally {
    Remove-Item Env:ADMIN_BOOTSTRAP_FULL_NAME,Env:ADMIN_BOOTSTRAP_EMAIL,Env:ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
    if ($inputPassword) { $inputPassword.Dispose() }
}
```

## Kiểm thử

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
cd frontend
npm run build
npm run lint
```

Integration test kiểm tra đúng schema và tài khoản Test trước khi chạy. Xem [nghiệm thu Phase 1](docs/phase-1-acceptance.md) để kiểm tra bằng trình duyệt. Bộ đếm thử sai hiện nằm trong bộ nhớ một instance. Xem thêm [giới hạn kỹ thuật](docs/technical-debt.md).

[Tài liệu API](docs/api-specification.md) · [Database](docs/database-design.md) · [Kiến trúc](docs/system-architecture.md) · [Audit Phase 2](docs/phase-2-audit-report.md) · [Nghiệm thu Phase 2](docs/phase-2-acceptance.md)

[Task 25 – Tìm kiếm sản phẩm](docs/task-25-product-search.md) giải thích truy vấn MySQL, phạm vi ADMIN/STAFF, thống kê và cách chạy kiểm thử Edge.

[Task 26 – Lọc sản phẩm](docs/task-26-product-filter.md) mô tả bộ lọc danh mục và trạng thái, quy tắc dropdown và các ca hồi quy tìm kiếm.

[Task 27 – Phân trang và sắp xếp sản phẩm](docs/task-27-product-pagination.md) mô tả contract PageResponse, cách URL điều phối truy vấn và cách phục hồi khi trang cuối không còn dữ liệu.

[Task 28 – Ngưỡng tồn kho tối thiểu](docs/task-28-product-minimum-stock.md) mô tả Flyway V7, hợp đồng tạo và sửa sản phẩm, cùng cách kiểm thử MySQL và Edge.

[Tổng kết Phase 3](docs/phase-3-summary.md) · [Báo cáo audit](docs/phase-3-audit-report.md) · [Checklist nghiệm thu](docs/phase-3-acceptance.md) · [Điều kiện Phase 4](docs/phase-4-readiness.md)

[Task 29 — Danh sách nhà cung cấp](docs/task-29-supplier-list.md)

[Task 30 — Thêm nhà cung cấp](docs/task-30-create-supplier.md)

[Task 31 — Xem chi tiết nhà cung cấp](docs/task-31-supplier-detail.md)

[Task 32 — Chỉnh sửa nhà cung cấp](docs/task-32-update-supplier.md)

[Task 33 — Ngừng sử dụng và kích hoạt lại nhà cung cấp](docs/task-33-supplier-status.md)

[Task 34 — Tìm kiếm, lọc và phân trang nhà cung cấp](docs/task-34-supplier-search-pagination.md)

[Tổng kết Phase 4](docs/phase-4-summary.md) · [Báo cáo audit](docs/phase-4-audit-report.md) · [Checklist nghiệm thu](docs/phase-4-acceptance.md) · [Điều kiện Phase 5](docs/phase-5-readiness.md)

[Task 35 — Danh sách và thống kê nhân viên](docs/task-35-employee-list.md)

[Task 36 — Tạo tài khoản nhân viên](docs/task-36-employee-create.md)

[Task 37 — Chỉnh sửa thông tin nhân viên](docs/task-37-employee-update.md)

[Task 38 — Khóa và mở khóa tài khoản nhân viên](docs/task-38-employee-lock-unlock.md)

[Task 39 — Tìm kiếm và lọc nhân viên](docs/task-39-employee-search-filter.md)

