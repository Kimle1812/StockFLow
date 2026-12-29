# Kiến trúc StockFlow Mini

Backend tổ chức theo chức năng. Package auth có Controller/DTO, Service/Transaction, Repository và Entity. config chứa CORS. Health Check độc lập. Dùng constructor injection và thực thể JPA nội bộ. Profile, tài khoản STAFF và đăng nhập trả DTO riêng.

Frontend tổ chức theo page, layout, components và adapter API. AuthProvider khôi phục danh tính qua /auth/me. DashboardGuard kiểm tra role. DashboardLayout tái sử dụng cho ADMIN và STAFF. Axios gắn bearer cho API đúng origin/path và chỉ xóa phiên khi 401 khớp với token đã gửi. React hiển thị dữ liệu người dùng qua text nodes.

Module category nằm cạnh auth. CategoryController chuyển principal đã xác minh cho CategoryService. Service giới hạn STAFF ở ACTIVE trước khi truy vấn JPQL và count, sau đó trả DTO phân trang. Thống kê dùng endpoint riêng. CategoryPage dùng chung cho hai vai trò, debounce tìm kiếm, giữ bộ lọc trên URL và hủy GET khi query, route hoặc phiên thay đổi. PUT và PATCH giữ khóa cùng một dòng trong transaction.

Module product đọc theo principal, fetch join Category trong truy vấn danh sách và ánh xạ DTO trước khi đóng transaction. ProductPage dùng chung DashboardLayout, DashboardGuard và Axios, với yêu cầu GET được hủy khi rời trang hoặc đổi phiên.

Luồng tạo sản phẩm chỉ dành cho ADMIN. Form lấy danh mục ACTIVE từ API danh mục phân trang. Service dùng lại khóa dòng danh mục, kiểm tra trạng thái và ghi Product trong cùng transaction. UI tải lại danh sách sau 201, hoặc xác minh bằng GET khi mất phản hồi POST.

Luồng xem chi tiết lấy ID từ dòng bảng. Modal gọi GET riêng, hủy request khi đóng hoặc đổi phiên. Service truy vấn theo ID và phạm vi trạng thái, fetch join Category và trả ProductResponse trong transaction chỉ đọc.

Luồng chỉnh sửa chỉ dành cho ADMIN. Modal nạp GET mới rồi dùng chung form tạo/sửa. PUT khóa Product theo PK. Chỉ khi đổi danh mục mới khóa Category đích. Dirty checking ghi trường thay đổi trong transaction và request no-op giữ updatedAt.

Luồng ngừng hoặc kinh doanh trở lại gửi PATCH với trạng thái đích. Service dùng cùng khóa Product như PUT và Hibernate DynamicUpdate chỉ ghi cột thay đổi. Modal xác nhận không đổi dữ liệu trước response. Sau 200, trang tải lại danh sách và đếm theo phản hồi GET.

```mermaid
flowchart LR
    R[React page] --> A[Axios]
    A --> J[Spring Security JWT]
    J --> C[SecurityContext và authorization]
    C --> H[Controller và DTO]
    H --> S[Service và transaction]
    S --> P[Repository]
    P --> M[MySQL]
    H --> U[AuthContext và UI]
```

- Đăng ký chuẩn hóa email, xác minh form, BCrypt rồi lưu STAFF PENDING. ADMIN duyệt hoặc từ chối qua API riêng. Hàng STAFF bị khóa trong transaction khi đổi trạng thái.
- Login xác minh mật khẩu trước khi tiết lộ trạng thái. JWT mang subject, issuer, expiry và phiên bản. Bảo vệ mỗi request bằng trạng thái và phiên bản trong MySQL. Nếu login giữ snapshot đã xác minh trước lúc đổi mật khẩu, token phát từ snapshot cũ không truy cập được protected API.
- Logout thực hiện update có điều kiện theo ID, trạng thái và phiên bản rồi dọn phiên cục bộ. Profile giữ phiên, khóa dòng khi ghi để đồng bộ với đổi trạng thái.
- Đổi mật khẩu kiểm tra BCrypt trong phạm vi khóa dòng và cập nhật hash, phiên bản, timestamp nguyên tử. Axios không tự retry thao tác ghi.
- CORS khai báo origin/method/header theo endpoint. CSRF được tắt với bearer gắn tường minh và không dùng cookie xác thực hay HTTP session. [Tài liệu Spring Security](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)
- Issuer Development giữ `stockflow`, schema `stockflow_mini_test` dùng `stockflow-test`. Môi trường triển khai độc lập cần khóa ký độc lập.

## Product Search

ProductPage debounce 350 ms rồi ghi keyword vào URL. Axios gọi GET và gửi JWT hiện hành. ProductService chuẩn hóa và escape keyword, sau đó ProductRepository thực hiện điều kiện vai trò, fetch join danh mục và thứ tự ổn định. Một GET thống kê riêng dùng COUNT theo phạm vi. React hủy GET cũ, đối chiếu mã request và token trước khi cập nhật kết quả.

ProductPage giữ danh mục và trạng thái trong cùng URL. Thay Select áp dụng cả bản nháp từ khóa còn chờ debounce. ProductFilters kiểm tra tham số, ProductService áp dụng quyền rồi chuyển sang truy vấn JPQL với các điều kiện tùy chọn. API dropdown dùng projection và EXISTS. Ba lượt đọc danh sách, thống kê và danh mục có lỗi và thao tác thử lại độc lập.

Task 27 mở rộng URL với page, size và sort. ProductPagination kiểm tra whitelist rồi tạo PageRequest. ProductRepository đưa sort và giới hạn xuống MySQL và dùng count query cùng phạm vi. ProductPage chỉ hiển thị dữ liệu khớp query và phiên, tự phục hồi tối đa một lần nếu trang hết dữ liệu.

Task 28 bổ sung minimumStock vào DTO và entity sản phẩm. Jackson phân biệt thiếu trường với JSON null. ProductService đọc ngưỡng hiện tại sau khi khóa dòng, nên một PUT cũ bỏ trường vẫn giữ ngưỡng. React dùng cùng luồng tạo và sửa, kiểm tra lại trường ngưỡng cùng các trường nghiệp vụ sau khi mất phản hồi PUT.
