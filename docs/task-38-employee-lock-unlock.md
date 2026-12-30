# Task 38 — Khóa và mở khóa tài khoản nhân viên

ADMIN mở **Nhân viên** tại `/admin/accounts`. ACTIVE có nút **Khóa**. LOCKED có nút **Mở khóa**. PENDING tiếp tục chờ phê duyệt hoặc từ chối. REJECTED không có thao tác đổi quyền đăng nhập.

## API và quy tắc chuyển đổi

Hai endpoint `PATCH /api/v1/admin/staff-accounts/{id}/lock` và `/{id}/unlock` yêu cầu ADMIN ACTIVE và ID Long dương. Request gửi không có body. Body ngoài hợp đồng hoặc ID sai trả 400. ID ADMIN và ID không tồn tại trả cùng 404. Gọi lặp khi đã ở trạng thái đích trả 409 `INVALID_TRANSITION`. Phản hồi thành công trả DTO tài khoản, không có credential hay token version. Flyway vẫn ở V8.

## Database, phiên và đồng thời

- Controller xác thực hình dạng request và ID. Service dùng `lockById` với `PESSIMISTIC_WRITE` để lấy đúng dòng User theo khóa chính. Service kiểm tra role STAFF và trạng thái sau khi đã khóa. Query khóa dòng không join bảng roles. Role được đọc để xác minh phạm vi.
- `User.lock` đổi ACTIVE → LOCKED, tăng `tokenVersion` và đổi timestamp trong cùng transaction. `User.unlock` đổi LOCKED → ACTIVE, giữ version đã tăng và mật khẩu hiện có. ADMIN tiếp tục dùng phiên hiện hành.
- Khi xác thực request bảo vệ, `StockFlowUserDetailsService.authenticateToken` lấy tài khoản hiện hành, kiểm tra ACTIVE và so version từ JWT. Token cấp trước khi khóa vẫn sai version sau mở khóa. STAFF cần đăng nhập lại để nhận token mới.
- Request đã qua xác thực trước commit có thể tiếp tục theo logic endpoint. Các writer hồ sơ và đổi mật khẩu kiểm tra trạng thái sau khi lấy khóa. Logout dùng UPDATE theo version và trạng thái. Transaction của thao tác khóa không hủy ngược request đã được server chấp nhận.
- Hai thao tác ghi trên cùng dòng chạy tuần tự. Hai request khóa gửi cùng lúc sẽ có một lần thành công và một conflict sau khi đọc lại trạng thái. Rollback sau flush hoàn tác cả trạng thái, version và timestamp.

## Frontend

`StaffAccountsPage` dùng lại modal xác nhận thao tác. Modal cho biết họ tên, email, vai trò, trạng thái và hậu quả thu hồi phiên. Axios gửi PATCH không body. Ref chặn bấm kép, AbortController và token giữ phản hồi thuộc đúng phiên. Sau thành công, UI giữ bộ lọc và tải lại danh sách lẫn thống kê. Nếu một trang đã hết kết quả, danh sách phục hồi về trang hợp lệ. Khi mất phản hồi, nút tải lại chỉ đọc dữ liệu, vì server có thể đã commit.

## Bài thực hành Postman trên Test

1. Đăng nhập STAFF trên hai client rồi xác nhận hai phiên truy cập được `GET /api/v1/auth/me`.
2. Dùng ADMIN khóa tài khoản. Thử lại cả hai phiên và đăng nhập STAFF bằng mật khẩu hiện tại. Hai phiên cũ nhận 401, đăng nhập đang LOCKED nhận 403.
3. Gọi lock lại để thấy 409. Gọi PATCH với body chứa role hoặc version để thấy 400.
4. Mở khóa, kiểm tra hai JWT cũ vẫn nhận 401, đăng nhập lại bằng mật khẩu cũ để nhận JWT mới.
5. So statistics trước và sau. Tổng STAFF giữ nguyên, ACTIVE và LOCKED đổi theo trạng thái.

## Ôn tập

1. Vì sao khóa đổi cả status lẫn tokenVersion?
2. Vì sao mở khóa giữ version thay vì đặt về 0?
3. Hai request lock cùng tới thì request sau đọc trạng thái nào?
4. Mất phản hồi PATCH có khẳng định giao dịch đã rollback được không?
5. Request đã được xác thực trước commit khác request đến sau commit thế nào?

**Đáp án:** Status chặn đăng nhập và truy cập khi LOCKED. Version thu hồi cả JWT cũ sau khi mở khóa. Writer thứ hai lấy lock sau writer trước và đọc LOCKED. Mất phản hồi có thể xảy ra sau commit nên cần GET lại. Request đã qua xác thực có thể tiếp tục, còn request xác thực sau commit phải thỏa trạng thái và version mới.

## Kết quả chạy thực tế

- Gradle `compileJava test build` PASS, 104 test, 0 lỗi, 0 bỏ qua. MySQL Test xác nhận hai request cùng đích trả 200/409, khóa chỉ tăng version một lần, hai phiên cũ vẫn nhận 401 sau unlock, ADMIN còn phiên, và rollback sau flush hoàn tác cả lock lẫn unlock.
- Edge `scripts/qa/run-employee-browser.ps1 -Access` PASS. Hủy không gửi PATCH, bấm kép chỉ gửi một PATCH, thống kê đổi sau lock, STAFF bị chặn đăng nhập khi LOCKED, mở khóa mất phản hồi được đối chiếu bằng GET. PATCH 401 đến trễ được mô phỏng tại Axios trên Test và không làm mất phiên STAFF mới. Hồi quy modal tạo và sửa nhân viên cũng qua trong lượt này.
- Frontend lint, TypeScript và build PASS. Vite còn cảnh báo kích thước chunk.
- MySQL 8.0.45, Flyway V8. Development fingerprint 7 bảng khớp. Health 200, PATCH thiếu JWT 401, preflight 200, fixture Test thuộc lượt chạy còn 0.
- Ảnh modal và trạng thái sau phục hồi nằm tại `build/qa/task38-browser-1ac97d6ffe4a`. Schema và EXPLAIN đã ghi tại `build/qa/task38/schema.txt`.
- Chưa chạy riêng toàn bộ ma trận lock/unlock đồng thời với login, logout, đổi mật khẩu hoặc hai STAFF khác nhau. Ca lọc ACTIVE làm mất trang sau lock, mất phản hồi lock, lỗi GET sau PATCH thành công và nghiệm thu thủ công vẫn cần xác minh riêng.
