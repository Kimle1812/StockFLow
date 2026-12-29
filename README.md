# StockFlow Mini

Ứng dụng quản lý kho nhỏ. Phase 1 gồm tài khoản, phân quyền và quản lý phiên. Phase 2 bổ sung tìm theo mã hoặc tên, lọc trạng thái, phân trang server và thống kê danh mục theo quyền. ADMIN có thể thêm, sửa, ngừng sử dụng và kích hoạt lại. STAFF chỉ xem danh mục ACTIVE.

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

Development dùng MySQL trên cổng 3306 với schema `stockflow_mini` và tài khoản `stockflow_app`. Test dùng `stockflow_mini_test` với tài khoản `stockflow_test`. Flyway quản lý V1–V5.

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

