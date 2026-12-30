# Task 30 — Thêm nhà cung cấp

ADMIN đang hoạt động được tạo nhà cung cấp qua `POST /api/v1/suppliers` với Bearer JWT. STAFF tiếp tục dùng chung trang danh sách với phạm vi ACTIVE. Route chi tiết, sửa và đổi trạng thái thuộc các task sau.

## Dữ liệu và API

Migration V8 đã cung cấp đủ các cột. Mã UNIQUE áp dụng cho cả bản ghi ACTIVE và INACTIVE. Tên có thể trùng. Điện thoại và mã số thuế lưu dạng chuỗi để giữ số 0 đầu. Chức năng này dùng bảng hiện tại và giữ phiên bản Flyway V8.

| Trường nhập | Quy tắc |
| --- | --- |
| code | Bắt buộc, 1–30 ký tự ASCII, gồm chữ cái, số, dấu gạch ngang hoặc gạch dưới. Trim và chuẩn hóa về chữ hoa. |
| name | Bắt buộc, tối đa 150 ký tự sau trim, giữ cách viết và hỗ trợ Unicode. |
| contactName, address, description | Tùy chọn, giới hạn lần lượt 100, 255, 500 ký tự. |
| phone | Tùy chọn, 7–15 chữ số và tối đa 20 ký tự sau trim. Chấp nhận dấu cộng ở đầu, khoảng trắng, chấm, ngoặc và gạch ngang. |
| email | Tùy chọn, tối đa 254 ký tự và phải đúng định dạng email. |
| taxCode | Tùy chọn. 10 hoặc 13 chữ số. Có thể dùng gạch ngang trước 3 số cuối của mã 13 chữ số. |

Trường tùy chọn rỗng thành NULL. API chỉ nhận chuỗi JSON hoặc null cho các trường trên, giới hạn thô 4096 đơn vị UTF-16 cho từng chuỗi. Trường lạ và trường do server quản lý bị từ chối. Server tạo ID, trạng thái ACTIVE và hai timestamp UTC.

POST thành công trả `201` và `SupplierResponse`. Dữ liệu sai trả `400 VALIDATION_ERROR` với `errors` theo trường khi Bean Validation có thông tin. Trùng mã trả `409 SUPPLIER_CODE_ALREADY_EXISTS`. Phiên không hợp lệ trả 401, thiếu quyền trả 403. CORS chỉ cấp GET và POST trên đường dẫn danh sách từ origin đã cấu hình.

## Luồng source code

`CreateSupplierRequest` chuẩn hóa trong constructor của record, sau đó `@Valid` kiểm tra ràng buộc. Deserializer cục bộ buộc đúng kiểu chuỗi và `@JsonAnySetter` từ chối thuộc tính ngoài DTO. Spring Security xác thực JWT và kiểm tra ADMIN trước khi gọi Controller.

`SupplierService.create` chạy trong transaction. `existsByCode` phát hiện bản trùng đã tồn tại. Trong hai transaction đồng thời, UNIQUE ở MySQL quyết định bản ghi thắng. `saveAndFlush` làm vi phạm constraint xuất hiện trong lần gọi hiện tại. Service chỉ chuyển lỗi MySQL 1062 của đúng index `uk_suppliers_code` thành 409. Exception thoát khỏi transaction để Spring rollback.

`SupplierPage` đọc role từ AuthContext để hiển thị nút. `CreateSupplierModal` dùng Ant Design Form giữ giá trị và lỗi của từng ô. `useRef` giữ request đang gửi để hai click nhanh không tạo hai POST. Cleanup hủy việc chờ ở trình duyệt. Token và AbortSignal ngăn phản hồi cũ cập nhật phiên mới. Việc hủy phía trình duyệt không quyết định kết quả commit ở MySQL.

Sau 201, trang đóng modal, hiện thông báo thành công rồi GET lại danh sách. Nếu GET lỗi, trang giữ thông báo thành công và cho thử lại GET. Nếu mất phản hồi POST, modal giữ dữ liệu đã nhập và cung cấp thao tác tải lại danh sách. Request ghi không tự động thử lại.

## Thực hành Postman

Trên Test, lấy token ADMIN và POST JSON `{"code":" ncc-test-001 ","name":"Nhà cung cấp kiểm thử","phone":"0901234567"}`. Kiểm tra 201, code `NCC-TEST-001`, trạng thái ACTIVE và số 0 đầu. Gửi lại để thấy 409, thêm `status` hoặc `id` để thấy 400, đổi sang token STAFF để thấy 403. Dùng mã fixture riêng và dọn theo đúng mã đó trong schema Test.

## Xác minh backend

MySQL 8.0.45 Test và Development có bảng suppliers từ Flyway V8. Gradle chạy 81 phương thức test, 81 thành công, 0 lỗi, 0 bỏ qua. Các kiểm thử mới chạy HTTP thật trên MySQL Test, gồm hai request đồng thời cùng mã với kết quả một 201, một 409 và một dòng trong DB. Frontend lint và production build đã chạy thành công.

Edge đã thử modal ở 1366 × 768 và bốn kích thước bổ sung. Luồng tạo dùng API thật trên MySQL Test. Lượt chạy xác minh ghi và tải lại dữ liệu, một POST khi bấm liên tiếp, hiển thị trùng mã tại ô mã, xác nhận bỏ form và giao diện STAFF.

Hồi quy Task 29 gồm GET 403 mô phỏng giữ phiên, đăng xuất trong lúc GET bị giữ, đăng nhập bằng vai trò khác sau đó, và GET với JWT Test có chữ ký hợp lệ đã hết hạn trả 401 rồi về Login. Ca cố tình giao phản hồi cũ sau khi phiên mới đã đăng nhập, cùng ca mất phản hồi POST hoặc lỗi GET ngay sau 201, chưa xác minh riêng trong Edge.

## Ôn tập

1. Vì sao constructor DTO chuẩn hóa trước Bean Validation?
2. Nếu cả hai request cùng vượt qua `existsByCode`, lớp nào đảm bảo chỉ lưu một bản ghi?
3. Vì sao chỉ ánh xạ lỗi 1062 của đúng index mã thành 409?
4. `useRef` và AbortController giải quyết hai vấn đề nào khác nhau?
5. Sau 201, vì sao trang GET lại ngay cả khi response đã có SupplierResponse?

<details>
<summary>Đáp án</summary>

1. Giới hạn nghiệp vụ áp dụng lên chuỗi sau trim, đúng với giá trị sẽ lưu.
2. Unique index trong MySQL đảm bảo tính duy nhất giữa các transaction.
3. Những lỗi khác có thể là lỗi schema hoặc hệ thống và cần được phân loại đúng.
4. `useRef` chặn gửi lặp đồng bộ. AbortController hủy chờ request khi modal bị tháo và hỗ trợ loại phản hồi cũ.
5. GET xác nhận danh sách, thứ tự và summary theo dữ liệu hiện tại của MySQL.

</details>
