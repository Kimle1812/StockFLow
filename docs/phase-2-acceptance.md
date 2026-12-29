# Nghiệm thu Phase 2

Development dùng tài khoản thật đã tồn tại. Chọn mã danh mục thử riêng nếu bạn chủ động muốn nghiệm thu thao tác ghi trên Development. Có thể thực hiện toàn bộ quy trình trên Test để giữ dữ liệu Development.

## ADMIN

1. Đăng nhập và mở **Danh mục**. Ghi nhận ba bộ đếm tổng, đang sử dụng và ngừng sử dụng.
2. Tạo danh mục với mã mới và tên tiếng Việt. Thử mã trùng và tên trùng. Kiểm tra thông báo nằm đúng trường.
3. Sửa tên và mô tả. Đối chiếu mã và ngày tạo. Mở lại form rồi hủy.
4. Mở hộp thoại ngừng sử dụng, kiểm tra mã và tên rồi thử hủy. Mở lại và xác nhận, kiểm tra trạng thái và bộ đếm.
5. Lọc INACTIVE và kích hoạt lại danh mục. Kiểm tra danh mục rời bộ lọc sau khi lưu.
6. Tìm theo mã, tên có dấu và chuỗi con. Thử thay bộ lọc, đổi trang và kích thước trang. Reload và Back/Forward để kiểm tra URL. Bấm **Đặt lại** để về cấu hình mặc định.
7. Nếu có đủ dòng Test, đứng ở trang cuối của bộ lọc ACTIVE và ngừng sử dụng dòng cuối trên trang. Kiểm tra UI trở về trang hợp lệ.
8. Đăng xuất và mở lại đường dẫn danh mục ADMIN. Xác nhận guard yêu cầu đăng nhập.

## STAFF

1. Đăng nhập bằng STAFF đã duyệt, mở **Danh mục** và đối chiếu danh sách chỉ có ACTIVE.
2. Tìm theo mã hoặc tên, đổi trang và kiểm tra bộ đếm ACTIVE. Quan sát quyền trên thanh công cụ và cột hành động.
3. Mở đường dẫn `/admin/categories` để kiểm tra guard theo vai trò. Quay lại danh mục STAFF và xác nhận phiên còn hoạt động.
4. Đăng xuất. Mở lại route STAFF để kiểm tra guard.

## Đối chiếu kỹ thuật

- [Hợp đồng API](api-specification.md) có mã phản hồi, phân trang và thống kê.
- [Task 19](task-19-category-query.md) có bài Postman và giải thích đoạn mã.
- [Báo cáo audit](phase-2-audit-report.md) ghi nhận bằng chứng tự động, giới hạn và tình trạng web Development.
