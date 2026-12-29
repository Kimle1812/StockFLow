# Kiến trúc StockFlow Mini

Backend tổ chức theo chức năng. Package auth có Controller/DTO, Service/Transaction, Repository và Entity. config chứa CORS. Health Check độc lập. Dùng constructor injection và thực thể JPA nội bộ. Profile, tài khoản STAFF và đăng nhập trả DTO riêng.

Frontend tổ chức theo page, layout, components và adapter API. AuthProvider khôi phục danh tính qua /auth/me. DashboardGuard kiểm tra role. DashboardLayout tái sử dụng cho ADMIN và STAFF. Axios gắn bearer cho API đúng origin/path và chỉ xóa phiên khi 401 khớp với token đã gửi. React hiển thị dữ liệu người dùng qua text nodes.

Module category nằm cạnh auth. CategoryController chuyển principal đã xác minh cho CategoryService. Service giới hạn STAFF ở ACTIVE trước khi truy vấn JPQL và count, sau đó trả DTO phân trang. Thống kê dùng endpoint riêng. CategoryPage dùng chung cho hai vai trò, debounce tìm kiếm, giữ bộ lọc trên URL và hủy GET khi query, route hoặc phiên thay đổi. PUT và PATCH giữ khóa cùng một dòng trong transaction.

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

