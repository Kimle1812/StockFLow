# Nợ kỹ thuật StockFlow Mini

| ID | Mức | Hạn chế và tác động | Xử lý khi phù hợp |
| --- | --- | --- | --- |
| TD-01 | P2 | Rate limiting nằm trong một tiến trình, đặt lại khi restart. IP là địa chỉ kết nối trực tiếp. | Trước khi triển khai nhiều instance, xác định mô hình proxy tin cậy và rate limit chia sẻ phù hợp. |
| TD-02 | P2 | sessionStorage giới hạn theo tab nhưng script cùng origin đọc được. Issuer Test tách miền xác thực, dùng lại khóa vẫn giới hạn vùng cách ly nếu khóa bị lộ. | Trước triển khai ngoài local, đánh giá CSP, quản lý khóa theo môi trường và cơ chế lưu phiên. |
| TD-03 | P2 | Bundle đã vượt ngưỡng cảnh báo Vite. Ant Design, route đồng bộ và các page cùng đi vào build hiện tại. | Đo route chunks và lazy loading khi UI kho mở rộng. |
| TD-04 | P3 | Hạ tầng production, HTTPS/proxy và quy trình phục hồi tài khoản chưa thuộc MVP. | Lập nghiệm thu deployment riêng. Forgot Password, Refresh Token và quản lý phiên từng thiết bị đi theo backlog sản phẩm. |
| TD-05 | P3 | Staff search dùng substring nên index thường khó phục vụ tốt. Chưa có số liệu quy mô lớn. | Đo bằng dữ liệu đại diện trước khi thay query hoặc thêm index. |
| TD-06 | P2 | Tìm chuỗi con danh mục dùng LIKE có wildcard đầu. EXPLAIN trên 54 dòng cho thấy quét bảng với keyword trên mã hoặc tên. | Đo với quy mô thực tế trước khi cân nhắc index hoặc phương pháp tìm kiếm khác. |
| TD-07 | P3 | Offset có thể dịch khi có ghi xen giữa các lần GET. Danh sách và thống kê có thể đọc ở hai thời điểm. Collation hiện tại phân biệt d và đ trong ca đã đo. | Giữ hành vi đã đặc tả cho MVP. Đánh giá lại khi nghiệp vụ đòi snapshot hoặc chuyển trang theo cursor. |
| TD-08 | P3 | PUT sản phẩm áp dụng lần ghi hợp lệ sau cùng. Khóa dòng tuần tự hóa transaction nhưng form đã mở lâu vẫn có thể ghi đè bản sửa trước. | Đánh giá optimistic locking hoặc precondition khi nghiệp vụ cần phát hiện bản sửa cũ. |
| TD-09 | P2 | Product search dùng LIKE với wildcard đầu và phụ thuộc collation MySQL. Hai GET danh sách và thống kê có thể quan sát hai thời điểm. | Đo theo quy mô thật. Chỉ thay phương pháp tìm kiếm khi phép đo hoặc yêu cầu tiếng Việt chỉ ra nhu cầu. |
| TD-10 | P3 | Product filter options tải toàn bộ danh mục được phép xem. Danh sách, options và statistics là ba GET có thể quan sát các lần ghi khác nhau. | Đo với danh mục lớn trước khi bổ sung tìm kiếm hoặc phân trang option. |
| TD-11 | P3 | Offset lớn làm MySQL bỏ qua nhiều dòng. Ghi xen giữa các lần GET có thể làm dòng dịch trang. Sort theo tên hoặc giá có thể cần filesort. | Đo theo độ sâu trang và phân bố dữ liệu trước khi cân nhắc cursor hoặc index. |
| TD-12 | P3 | Ngưỡng tối thiểu hiện dùng số nguyên theo một đơn vị của sản phẩm. Lần đổi đơn vị cần được kiểm tra thủ công. | Chỉ bổ sung chuyển đổi đơn vị khi có nghiệp vụ kho và quy tắc quy đổi. |
| TD-13 | P3 | API dùng Long cho ID, frontend nhận JSON number. ID vượt miền số nguyên an toàn của JavaScript sẽ cần contract khác. | Chỉ thay representation sau khi đo nhu cầu và thống nhất tương thích API. |

