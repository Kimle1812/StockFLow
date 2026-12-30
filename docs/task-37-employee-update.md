# Task 37 — Chỉnh sửa thông tin nhân viên

ADMIN mở **Nhân viên → Chỉnh sửa** tại `/admin/accounts`. Form đọc dữ liệu mới nhất theo ID. Họ tên, điện thoại và địa chỉ có thể sửa. Email, vai trò và trạng thái chỉ đọc. Chức năng áp dụng cho cả bốn trạng thái STAFF. Hồ sơ cá nhân của STAFF tiếp tục dùng API hiện có.

## Database và Backend

Flyway V8 đã có đủ cột trong `users`. API nằm dưới `/api/v1/admin/staff-accounts`. Dữ liệu nhân viên dùng khóa ngoại `users.role_id` trỏ đến `roles`.

- `StaffAccountController` chỉ nhận ID Long dương, DTO và phương thức HTTP. Spring Security kiểm tra ADMIN trước controller. Non-STAFF và ID chưa tồn tại trả cùng 404 `STAFF_NOT_FOUND`.
- `UpdateStaffAccountRequest` kiểm tra tên 2–100 ký tự, số điện thoại theo quy tắc profile và địa chỉ tối đa 255 ký tự. JSON phải dùng kiểu string cho ba trường và từ chối trường dư. Trường tùy chọn bị bỏ qua, null hoặc rỗng đều xóa giá trị tương ứng. Luồng chuẩn hóa giữ dấu tiếng Việt và số 0 đầu.
- `StaffAccounts.update` dùng `@Transactional` và `UserRepository.lockById`. Hibernate khóa một dòng `users` qua primary key với `FOR UPDATE`. Sau lock, service kiểm tra role rồi gọi `User.updateProfile`. Hibernate có thể gửi lại nhiều cột từ entity có thay đổi. Lock bảo đảm service đọc được dữ liệu hiện hành trước khi ghi, và cơ chế no-op giữ nguyên cả `updatedAt` lẫn `tokenVersion`.
- Profile cá nhân cũng khóa dòng User. Đổi mật khẩu lấy khóa rồi dùng UPDATE theo trạng thái và token version. Logout dùng UPDATE có điều kiện, câu UPDATE lấy khóa dòng tại DB. Approval và khóa/mở khóa dùng query khóa hiện hành theo ID và role. Luồng Task 37 giữ nguyên các writer này. Hai cập nhật hợp lệ cùng trường theo lần ghi thành công cuối.

## Frontend

`EditStaffAccountModal` mount theo ID. Effect tải lại detail, dùng AbortController, request ID và token để bỏ phản hồi cũ. Form so giá trị đã chuẩn hóa với baseline trước khi bật lưu. PUT gửi ba trường qua Axios. Ref chặn double-submit. Sau 200, trang tải lại list và statistics với bộ lọc hiện hành, giữ trang nếu hợp lệ. Khi mất phản hồi PUT, modal yêu cầu GET lại detail trước khi cho lưu tiếp. Khi PUT thành công nhưng GET danh sách lỗi, thông báo thành công vẫn hiển thị và nút thử lại chỉ gửi GET.

## Thực hành Postman trên Test

1. Mở `GET /api/v1/admin/staff-accounts/{id}` bằng JWT ADMIN.
2. Gửi PUT với `{"fullName":"Nguyễn Văn An","phone":"0901234567","address":"Hà Nội"}`. Kiểm tra email và trạng thái giữ nguyên.
3. Gửi cùng giá trị lần nữa và so `updatedAt`. Thêm `status` hoặc gửi phone dạng số để thấy 400.
4. Bỏ phone hoặc truyền null. Đọc lại GET để thấy trường đã xóa.
5. Thử ID ADMIN, ID ngoài Long, JWT STAFF và request thiếu JWT. Đối chiếu 404, 400, 403 và 401.
6. Khi STAFF đang có phiên, sửa họ tên bằng ADMIN rồi gọi hồ sơ cá nhân bằng JWT STAFF cũ. Tên mới có thể đọc qua phiên hiện có.

## Ôn tập

1. Vì sao GET detail cần chạy lại khi mở modal?
2. Vì sao email bất biến trong Task 37?
3. Vì sao khóa dòng cần lấy trước khi đọc dữ liệu để ghi?
4. Khi thiếu phone trong PUT, giá trị cũ còn không?
5. Vì sao retry sau lỗi mạng phải là GET detail?
6. Khi một request sửa profile và một request khóa cùng đến, phép đo nào chứng minh giữ đúng phiên?

**Đáp án:** GET lấy dữ liệu server mới nhất. Email là định danh đăng nhập. Lock tuần tự hóa writer trước khi đọc và ghi entity để tránh dùng trạng thái cũ. PUT thay thế cả nhóm trường nên thiếu phone sẽ xóa. Client có thể mất phản hồi sau commit nên cần đọc lại thay vì gửi PUT lặp. Kiểm tra `tokenVersion`, trạng thái LOCKED và việc JWT đã phát trả 401.

## Kết quả kiểm thử

- Backend `compileJava test build` PASS. 102/102 test, 0 lỗi và 0 bỏ qua. MySQL xác nhận ID sai, ID ADMIN, request có trường dư, chuẩn hóa profile, no-op, phiên STAFF tiếp tục hoạt động và cập nhật đồng thời với LOCK. Log Hibernate có `WHERE id=? FOR UPDATE`.
- Hồi quy Task 36 PASS cho luồng tạo, JWT malformed/sai chữ ký/hết hạn trên POST, rollback sau INSERT đã flush và POST 401 đến trễ qua fault injection. Fixture rollback không còn bản ghi.
- Frontend lint, TypeScript và build PASS. Vite vẫn cảnh báo kích thước chunk.
- Edge trên MySQL Test PASS cho detail mới, email chỉ đọc, lưu giữ trang 2, GET lại đúng tên mới khi phản hồi PUT bị mất, và đổi phiên ADMIN sang STAFF. Chạy lại bằng `powershell.exe -NoProfile -File scripts/qa/run-employee-browser.ps1 -Edit`. Ảnh ở `build/qa/task37-browser-6c9bd9fdf397`.
- Flyway V8. Development fingerprint 7 bảng khớp, 0 fixture Test còn lại, PUT thiếu JWT trả 401 và CORS preflight trả 200. Health trả 200.
- Chưa chạy riêng tất cả tổ hợp concurrent PUT với self-profile, đổi mật khẩu, logout, unlock, approve/reject. Chưa ép GET danh sách thất bại ngay sau PUT 200, PUT 401 đến trễ hoặc rollback cưỡng bức của PUT. Nghiệm thu thủ công Development đang chờ.
