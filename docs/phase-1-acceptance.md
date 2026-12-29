# Nghiệm thu Phase 1 — Xác thực và phân quyền

Tài liệu này giữ kết quả nghiệm thu Task 14. Xem [báo cáo audit cuối Phase 1](phase-1-audit-report.md) để biết kết quả chạy lại và quyết định sẵn sàng Phase 2.

## Phạm vi

**Kết quả nghiệm thu: PASS cho Task 09–14.** Bộ kiểm thử trên MySQL Test và hồi quy Edge đã chạy thành công.

| Task | Chức năng | Bằng chứng backend |
| --- | --- | --- |
| 09 | CLI khởi tạo ADMIN duy nhất, đăng ký STAFF PENDING và quản lý trạng thái STAFF | RegistrationIntegrationTest, ràng buộc ADMIN duy nhất trên MySQL Test |
| 10 | Đăng nhập theo trạng thái, JWT HS256 và khôi phục danh tính | LoginIntegrationTest |
| 11 | Phân quyền ADMIN/STAFF, chặn mặc định, phân biệt 401 và 403 | LoginIntegrationTest và RegistrationIntegrationTest |
| 12 | Đăng xuất thu hồi toàn bộ token phiên bản cũ | LoginIntegrationTest |
| 13 | Đọc và cập nhật hồ sơ cá nhân, đồng bộ Header | LoginIntegrationTest và kiểm tra Flyway V4 |
| 14 | Đổi mật khẩu, thu hồi phiên và giới hạn xác minh mật khẩu hiện tại | ChangePasswordIntegrationTest và PasswordAttemptLimiterTest |

Xem [Business Rules](business-rules.md) và [Permission Matrix](permission-matrix.md) để đối chiếu các quyền đã áp dụng.

## Database

- V1 kiểm tra Flyway, V2 tạo nền tảng vai trò và tài khoản, V3 bổ sung quy trình duyệt và phiên bản token, V4 thêm số điện thoại và địa chỉ.
- Task 14 tái sử dụng `users.password_hash`, `token_version` và `updated_at`. Khóa dòng và một câu cập nhật trong transaction bảo vệ các thao tác đồng thời. Test ép tràn BIGINT xác nhận MySQL từ chối cập nhật và giữ nguyên hash, phiên bản, timestamp.
- MySQL Test dùng `stockflow_mini_test`. Hai tài khoản Development không được dùng để thử đổi mật khẩu.

## API và màn hình

| Quyền | API |
| --- | --- |
| Công khai | GET /api/v1/health, POST /api/v1/auth/register, POST /api/v1/auth/login |
| ADMIN và STAFF ACTIVE | GET /api/v1/auth/me, POST /api/v1/auth/logout, GET và PUT /api/v1/users/me, POST /api/v1/auth/change-password |
| ADMIN ACTIVE | GET /api/v1/admin/staff-accounts và /api/v1/admin/staff-accounts/{id}, PATCH /api/v1/admin/staff-accounts/{id}/{approve,reject,lock,unlock} |

Các màn hình gồm Trang chủ, Đăng ký, Đăng nhập, Admin Dashboard, Staff Dashboard, Tài khoản & quyền, Thông tin cá nhân và Đổi mật khẩu. Mỗi role dùng layout hiện có, hồ sơ và đổi mật khẩu dùng chung component theo role.

## Chạy ứng dụng

Terminal backend, từ thư mục gốc StockFlow:

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
$env:STOCKFLOW_FRONTEND_ORIGINS = 'http://127.0.0.1:20010'
.\gradlew.bat bootRun --args="--server.address=127.0.0.1 --server.port=20011"
```

Terminal frontend:

```powershell
cd frontend
$env:VITE_API_BASE_URL = 'http://127.0.0.1:20011/api/v1'
npm run dev -- --host 127.0.0.1 --port 20010 --strictPort --bypass-lock
```

Mở `http://127.0.0.1:20010/login`. Nếu dùng schema Test để đổi mật khẩu, trỏ `DB_URL`, `DB_USERNAME` và `DB_PASSWORD` sang các biến `TEST_DB_*` trong đúng tiến trình backend sau khi nạp cấu hình. Dùng tài khoản thử đã tạo trên schema Test.

## Kiểm thử tay

1. Đăng ký STAFF. Kiểm tra đăng nhập bị từ chối trước khi ADMIN duyệt.
2. Duyệt STAFF qua Tài khoản & quyền. Đăng nhập STAFF, thử truy cập trực tiếp route ADMIN rồi sửa tên và điện thoại của chính mình.
3. Mở Đổi mật khẩu từ avatar. Kiểm tra Hủy và lỗi mật khẩu hiện tại đều giữ phiên.
4. Đổi bằng mật khẩu hợp lệ. Dùng Postman kiểm tra JWT cũ nhận 401 ở `/auth/me`, mật khẩu cũ không đăng nhập được và mật khẩu mới hoạt động.
5. Khi mô phỏng mất phản hồi, kiểm tra giao diện hiển thị kết quả chưa xác định và Network không gửi lại request.

## Kết quả và giới hạn

- Backend đạt 33/33 test, gồm 25 test hồi quy đã có, 7 test đổi mật khẩu và 1 test giới hạn thử sai với đồng hồ điều khiển được. `compileJava`, `test`, `build`, frontend build và lint đều đạt.
- Edge 1366 × 768 xác minh đăng ký và duyệt STAFF, đăng nhập theo role, hai Dashboard, hồ sơ của cả hai role và đổi mật khẩu. Hai context trình duyệt xác nhận token cũ bị từ chối và phiên cũ bị xóa sau 401. Đã giữ rồi ngắt phản hồi HTTP thật sau khi MySQL commit để kiểm tra cảnh báo kết quả chưa xác định. Đã thả phản hồi thành công đến muộn để kiểm tra phiên mới vẫn hoạt động.
- Hồi quy Logout trên Edge xác nhận ADMIN và STAFF đăng xuất được, Hủy giữ phiên, Back và reload bị guard chặn, offline chỉ xóa cục bộ và báo chưa xác nhận thu hồi phiên.
- Backend kiểm tra payload lạ, giới hạn BCrypt theo UTF-8, mật khẩu Unicode, lỗi khi dùng lại mật khẩu, rollback MySQL và các luồng cập nhật đồng thời với logout, khóa và hồ sơ.
- Bộ đếm xác minh đổi mật khẩu nằm trong bộ nhớ một tiến trình, theo tài khoản và cửa sổ 5 phút. Khởi động lại backend đặt lại bộ đếm. Phương án hiện tại phù hợp môi trường một instance.
- Vite cảnh báo bundle JavaScript vượt 500 kB sau minify. Tối ưu bundle nằm ngoài phạm vi Phase 1.
- Đổi mật khẩu thu hồi toàn bộ phiên thuộc phiên bản cũ. Browser context khác xóa phiên khi nhận 401 từ protected API.

