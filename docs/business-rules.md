# StockFlow Mini — Quy tắc đăng ký

- StockFlow Mini phục vụ một cửa hàng. `ADMIN` là chủ cửa hàng. `STAFF` là nhân viên kho và sẽ được ADMIN tạo tài khoản trong module quản lý nhân viên.
- Đăng ký công khai chỉ dùng để tạo ADMIN đầu tiên. Backend gán role. Client không gửi role hoặc trạng thái tài khoản.
- Backend yêu cầu mã thiết lập từ `ADMIN_SETUP_CODE`, không có mã mặc định và giới hạn số lần thử sai. Mã không được ghi vào log, trả về API, đưa vào Git hay cấu hình `VITE_*`, hoặc lưu trong browser storage. Dùng HTTPS khi triển khai ngoài localhost.
- Tạo ADMIN và tiêu thụ quyền khởi tạo trong cùng transaction, có cơ chế đồng bộ ở database. Giao dịch thất bại giữ nguyên quyền khởi tạo. Khởi động lại hoặc khóa hay xóa ADMIN không mở lại đăng ký.
- Email được trim và chuyển thành chữ thường trước khi lưu. Database bảo đảm email duy nhất. Mật khẩu được băm bằng BCrypt.
- Khi đăng ký thành công, frontend chuyển đến `/login`. API đăng ký không cấp JWT và không thiết lập phiên đăng nhập.
