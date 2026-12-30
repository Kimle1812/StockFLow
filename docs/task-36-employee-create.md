# Task 36 — Tạo tài khoản nhân viên

ADMIN mở **Nhân viên → Thêm nhân viên** tại `/admin/accounts`. Tài khoản tạo trực tiếp thuộc STAFF, có trạng thái ACTIVE và ghi nhận ADMIN kích hoạt. Public registration tiếp tục tạo PENDING.

## Quyết định về mật khẩu

Chủ dự án chọn giữ Flyway V8 và đổi mật khẩu tự nguyện. Mật khẩu do ADMIN nhập vẫn đăng nhập được cho đến khi nhân viên tự đổi qua chức năng hiện có. Hãy chuyển mật khẩu ban đầu qua kênh riêng và hướng dẫn nhân viên tự đổi. Tính năng dùng `users` và `roles`.

## Luồng xử lý

1. Modal kiểm tra họ tên, email, hồ sơ tùy chọn, số byte UTF-8 và xác nhận mật khẩu. Mật khẩu được giữ trong form trong lúc nhập và xóa khi hoàn tất hoặc đóng.
2. `staffAccountApi.ts` gửi một POST qua Axios. Spring Security xác thực phiên và giới hạn phương thức POST ở ADMIN. CORS dùng danh sách origin hiện có.
3. `CreateStaffAccountRequest` cho phép sáu trường chuỗi, từ chối trường dư, chuẩn hóa tên, email và hồ sơ. Password giữ đúng ký tự nhập. `StaffAccounts.create` kiểm tra lại xác nhận và giới hạn 72 byte rồi dùng PasswordEncoder hiện có.
4. Trong cùng transaction, service chọn role STAFF từ database, cập nhật profile và gọi `User.approve` để gán ACTIVE cùng metadata. `saveAndFlush` thực thi INSERT. UNIQUE email cũng bảo vệ trường hợp tranh chấp với public registration. Handler hiện có chuyển lỗi UNIQUE email thành 409.
5. DTO trả hồ sơ và trạng thái, không serialize credential. Khi nhận 201, React xóa form, về trang đầu, giữ bộ lọc và tải lại list/statistics bằng GET. Nếu POST mất phản hồi, UI chặn gửi lại và cho tải lại dữ liệu để đối chiếu.

## Kiểm tra bằng Postman trên Test

- Dùng JWT ADMIN gọi `POST /api/v1/admin/staff-accounts` với `fullName`, `email`, `password`, `confirmPassword` và hai trường tùy chọn `phone`, `address`. Kỳ vọng 201, STAFF và ACTIVE.
- Gửi cùng email lần nữa để nhận 409. Gửi thêm `role` hoặc `status` để nhận 400. Dùng JWT STAFF để thấy 403.
- Thử public registration với email khác, kiểm tra tài khoản ở PENDING. So sánh statistics trước và sau khi tạo qua ADMIN.
- Tạo trên trang 2 rồi kiểm tra về trang đầu. Đổi sang bộ lọc PENDING và kiểm tra số đếm toàn cục vẫn tăng khi tạo ACTIVE.

## Ôn tập

1. Vì sao kiểm tra email tồn tại vẫn cần UNIQUE trong database?
2. Vì sao BCrypt kiểm tra byte UTF-8 thay vì số ký tự?
3. Spring Security và DTO bảo vệ hai phần nào của request?
4. Tại sao cần lưu việc kích hoạt cùng transaction tạo tài khoản?
5. Vì sao nút tải lại sau lỗi mạng chỉ gửi GET?

**Đáp án:** UNIQUE xử lý hai request cùng vượt qua kiểm tra trước ghi. Một ký tự tiếng Việt có thể dùng nhiều byte. Security kiểm soát người gọi, DTO kiểm soát dữ liệu người đó gửi. Transaction đảm bảo hồ sơ và metadata cùng thành công hoặc cùng rollback. Lỗi mạng có thể xảy ra sau khi database đã commit.

**Bài tập:** chạy hai POST cùng email trên Test và dùng SQL kiểm tra database chỉ có một dòng, đối chiếu HTTP 201/409 với trạng thái tài khoản.

## Kết quả chạy thực tế

- Gradle `compileJava test build` PASS. 99 bài, 0 fail, 0 skipped. Lượt đầu gặp lỗi dọn fixture vì `approved_by` tham chiếu ADMIN. Đã đảo thứ tự dọn fixture và chạy lại toàn bộ.
- Backend test xác nhận ADMIN 201, STAFF 403, thiếu JWT 401, chuẩn hóa hồ sơ, khớp BCrypt, từ chối trường hệ thống và password vượt 72 byte UTF-8. Khi ADMIN POST đồng thời với public registration cùng email, chỉ còn một tài khoản, một HTTP 201 và một HTTP 409.
- Edge chạy qua `scripts/qa/run-employee-browser.ps1 -Create`. PASS cho modal thật trên Test, double-submit, về trang đầu, thống kê cập nhật, duplicate, hủy form, POST đã commit nhưng mất phản hồi, tải lại bằng GET và 401 đến trễ giữa hai phiên. Ảnh nằm tại `build/qa/task36-browser-371f4399aa0a`.
- Frontend lint, TypeScript và build PASS. Vite còn cảnh báo kích thước chunk.
- Development Flyway V8, Health 200, CORS preflight cho POST 200, POST thiếu JWT 401. Fingerprint 7 bảng giữ nguyên. Fixture Test của lượt chạy còn 0.
- Ma trận JWT sai chữ ký/hết hạn/thu hồi riêng cho POST, rollback được gây lỗi chủ động sau flush, ca 401 đến trễ riêng của POST và nghiệm thu thủ công Development chưa được chạy riêng. Lượt 401 đến trễ của Edge áp dụng cho GET hồi quy Task 35.
