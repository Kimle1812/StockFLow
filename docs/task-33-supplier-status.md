# Task 33 — Ngừng sử dụng và kích hoạt lại nhà cung cấp

ADMIN có tài khoản ACTIVE được gửi `PATCH /api/v1/suppliers/{id}/status`. Payload chỉ có `status` với giá trị chính xác `ACTIVE` hoặc `INACTIVE`. STAFF chỉ xem các nhà cung cấp ACTIVE qua GET. Sau khi ADMIN đổi sang INACTIVE, STAFF sẽ không thấy bản ghi ở danh sách và GET chi tiết trả cùng lỗi 404 như ID không tồn tại.

## Schema và hợp đồng

Sử dụng bảng suppliers và lịch sử Flyway V8. Bản ghi và mã duy nhất vẫn giữ chỗ khi INACTIVE. Các trường thông tin, ID, mã và ngày tạo giữ nguyên. Chỉ trạng thái và thời điểm cập nhật đổi khi chuyển trạng thái thực tế.

| HTTP | Kết quả |
| --- | --- |
| 200 | SupplierResponse đầy đủ sau cập nhật hoặc khi trạng thái đã đúng. |
| 400 | ID sai, status thiếu hoặc không đúng kiểu và giá trị, trường lạ trong JSON. |
| 401 | JWT không hợp lệ. |
| 403 | Tài khoản không có quyền PATCH. |
| 404 | ID hợp lệ nhưng không có nhà cung cấp. |
| 500 | Lỗi hệ thống. |

CORS dành riêng cho PATCH trên đường dẫn trạng thái, từ origin được cấu hình và chỉ với header cần thiết.

## Backend

`UpdateSupplierStatusRequest` buộc status là chuỗi JSON. `@NotNull` và `@Pattern` giới hạn enum, còn `@JsonAnySetter` từ chối trường ngoài DTO.

`SupplierController.updateStatus` nhận principal và gọi service. `SupplierService.updateStatus` kiểm tra ADMIN và ID, dùng cùng `findByIdForUpdate` với PUT. `@Transactional` giữ row lock qua lúc Hibernate flush và commit. `Supplier.changeStatus` trả ngay khi trạng thái đã đúng. Nhánh này không làm entity dirty và không đổi updatedAt. Hai PATCH cùng target sau khi xếp hàng ở khóa chỉ ghi một lần. PATCH và PUT cùng dòng đọc trạng thái mới nhất dưới khóa và chỉ thay đổi nhóm trường của mình.

## Frontend

`SupplierPage` lưu ID, tên, mã, token và target lúc mở modal. ADMIN thấy nút tương ứng với trạng thái hiện tại. STAFF tiếp tục thấy nút xem chi tiết.

`SupplierStatusModal` gửi PATCH sau xác nhận. `useRef` giữ request đang chạy để chặn bấm lặp. `AbortController` hủy chờ khi unmount. Kiểm tra identity và token trước khi áp dụng phản hồi. Việc hủy chờ trên trình duyệt không quyết định transaction bên MySQL.

Khi nhận 200, trang hiện thông báo thành công và tải lại danh sách. Số đếm đến từ GET. Khi mất phản hồi hoặc gặp lỗi hệ thống, modal yêu cầu tải lại để xác nhận trạng thái thực tế. Nếu PATCH đã thành công nhưng GET lỗi, trang giữ thông báo thành công, cảnh báo và cho thử lại GET.

## Bằng chứng Edge và SQL

- Backend compile, test và build thành công với 93 test PASS, 0 lỗi và 0 bỏ qua. Test rollback gây lỗi sau flush và kiểm tra dòng trở về đúng snapshot. Test concurrency kiểm tra cùng target, target trái ngược, PUT chạy cùng PATCH, ID độc lập và STAFF chỉ đọc dữ liệu đã commit.
- Development giữ Flyway V8 trên MySQL 8.0.45. Checksum toàn bộ bảng và lịch sử Flyway khớp trước và sau triển khai. Lint, TypeScript và Vite build thành công.

- Edge kiểm tra hai chiều trạng thái, hủy không gửi PATCH, double-click chỉ gửi một PATCH, số đếm và khả năng xem của STAFF trước và sau trạng thái thay đổi. Điều chỉnh kích thước ở 1440 × 900, 1366 × 768, 1280 × 720, 1024 × 768 và 390 × 844 không tạo overflow ngang toàn trang.
- Hibernate thực thi SELECT FOR UPDATE theo ID. Script giữ kết quả database và đếm log UPDATE quanh no-op PATCH. Không có thêm lệnh UPDATE và updatedAt giữ nguyên.
- Kịch bản mất phản hồi chặn 200 của PATCH sau commit. Kịch bản lỗi GET cho 200 đi qua rồi chặn GET tiếp theo. Nút tải lại và thử lại đều chỉ gửi GET.
- Harness giữ kết quả PATCH thật ở biên Promise, đăng xuất ADMIN và đăng nhập STAFF, rồi giải phóng kết quả cũ. STAFF không thấy cảnh báo thành công hoặc dữ liệu ngoài phạm vi. Guard của interceptor 401 giữ nguyên và ca cưỡng bức 401 cũ đã được kiểm tra riêng ở Task 32.

## Thực hành trên Test

1. Với JWT ADMIN, PATCH `{"status":"INACTIVE"}` cho một ID fixture ACTIVE. Gọi GET với ADMIN và STAFF để so sánh.
2. Gửi lại cùng target. Đối chiếu updatedAt và SQL.
3. Kích hoạt lại bằng `{"status":"ACTIVE"}`. Xác minh STAFF lại xem được chi tiết.
4. Đổi sang token STAFF, thử PATCH. Sau đó dùng ADMIN thử status dạng số, khác hoa thường hoặc thêm trường code.
5. Dọn fixture theo mã cụ thể trong schema Test.

## Ôn tập

1. Vì sao API nhận trạng thái đích rõ ràng?
2. Vì sao mã vẫn được giữ chỗ khi INACTIVE?
3. Hai PATCH cùng target tương tác thế nào với row lock và nhánh no-op?
4. Vì sao không tự retry PATCH khi mất phản hồi?
5. STAFF nhìn thấy thay đổi ở thời điểm nào?

<details>
<summary>Đáp án</summary>

1. Cùng request có cùng ý nghĩa dù trạng thái đang hiển thị đã thay đổi.
2. Bản ghi vẫn còn và mã là định danh nghiệp vụ xuyên suốt vòng đời.
3. Request sau đọc trạng thái đã commit dưới khóa rồi trả no-op nếu đã đúng.
4. Backend có thể đã commit dù client mất phản hồi. GET xác minh trạng thái hiện tại.
5. Request GET mới đọc sau commit sẽ phản ánh trạng thái đã lưu.

</details>
