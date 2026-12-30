# Task 31 — Xem chi tiết nhà cung cấp

Task này bổ sung thao tác xem từ bảng nhà cung cấp cho ADMIN và STAFF. Dữ liệu đọc từ bảng suppliers của Flyway V8 bằng ID, không thay đổi schema hoặc timestamp.

## Hợp đồng API

Gọi `GET /api/v1/suppliers/{id}` với Bearer JWT. ID phải là số nguyên dương trong phạm vi Java Long. Thành công trả HTTP 200 cùng `SupplierResponse` với 12 trường như Task 29. Phản hồi chi tiết có `Cache-Control: no-store`.

| HTTP | Trường hợp |
| --- | --- |
| 200 | ADMIN xem ACTIVE hoặc INACTIVE. STAFF xem ACTIVE. |
| 400 | Đoạn ID trong URL không phải số nguyên dương hợp lệ hoặc vượt phạm vi Long. |
| 401 | JWT thiếu, không hợp lệ, hết hạn hoặc bị thu hồi. |
| 403 | Chính sách quyền từ chối truy cập. |
| 404 | Bản ghi không tồn tại hoặc STAFF yêu cầu ID INACTIVE. Cả hai trả cùng `SUPPLIER_NOT_FOUND`. |
| 500 | Lỗi hệ thống với thông báo chung. |

CORS cho đúng đường dẫn chi tiết với GET và header Authorization từ origin được cấu hình. Các phương thức ghi theo ID vẫn dùng chính sách từ chối mặc định.

## Database và backend

`SupplierController.detail` nhận `@PathVariable` và `@AuthenticationPrincipal`. `SupplierService.getById` xác thực cú pháp ID, chọn truy vấn theo role rồi ánh xạ kết quả sang DTO. ADMIN dùng `findById`. STAFF dùng `findByIdAndStatus(id, ACTIVE)` để điều kiện trạng thái chạy ngay trong SQL. Cả hai truy vấn dựa trên khóa chính hiện tại. `@Transactional(readOnly = true)` phù hợp với luồng đọc và không có lời gọi ghi trong service.

## Frontend và luồng request

Nút con mắt có tooltip và tên truy cập. `SupplierPage` lưu ID và token phiên đã mở modal. `SupplierDetailModal` gọi `getSupplierById` qua Axios interceptor. Mỗi lần mở tạo thành phần modal mới và GET mới. `useState` giữ kết quả, lỗi và lần thử lại. `useEffect` chạy request theo ID và cleanup hủy request. `useRef` phân biệt các request. Modal kiểm tra cả identity, AbortSignal và token đang lưu trước khi cập nhật.

`Descriptions` hiển thị trường tùy chọn rỗng là “Chưa cập nhật”. Ghi chú là văn bản React và giữ xuống dòng. Timestamp không có offset từ API được hiểu là UTC và nhãn hiển thị UTC. JavaScript number chỉ biểu diễn chính xác số nguyên đến `Number.MAX_SAFE_INTEGER`. UI từ chối gọi detail với ID ngoài vùng an toàn, trong khi API giữ hợp đồng Java Long.

## Bài thực hành Postman trên Test

1. Đăng nhập ADMIN và gọi GET danh sách để chọn một ID ACTIVE và một ID INACTIVE.
2. Gọi GET chi tiết từng ID, đối chiếu các trường liên hệ. Lặp lại bằng token STAFF.
3. So sánh hai phản hồi 404 khi STAFF gọi ID INACTIVE và ID không tồn tại.
4. Thử ID `0` hoặc `9223372036854775808` và bỏ token ở một request hợp lệ để so sánh 400 với 401.

## Kết quả chạy

- Gradle compile, test và build thành công. Có 84 test PASS, 0 lỗi và 0 bỏ qua. Frontend lint, kiểm tra TypeScript và Vite build đạt.
- MySQL 8.0.45 giữ Flyway V8. EXPLAIN với ID fixture đã tồn tại dùng PRIMARY, kiểu truy cập const cho cả hai role. Log Hibernate xác nhận truy vấn STAFF có cả điều kiện ID và status. Integration test so sánh dòng trước và sau GET.
- Edge kiểm tra dữ liệu thật cho ADMIN và STAFF, optional null, ghi chú dạng text, loading, lỗi mạng và thử lại, mở lại lấy dữ liệu mới, chuyển từ A sang B và năm kích thước màn hình.
- REG-T30-01 chặn phản hồi 201 ở Edge sau khi backend commit. Kiểm tra DB có đúng một dòng, giữ thông báo chưa xác nhận và phục hồi bằng GET.
- REG-T30-02 cho phản hồi 201 thật đi qua rồi chặn GET. UI giữ thông báo tạo thành công và retry chỉ tải danh sách.
- REG-T30-03 giữ phản hồi POST trong Edge, đăng xuất và đăng nhập STAFF. Khi thử giải phóng phản hồi cũ, DevTools xác nhận request đã bị hủy. Phiên STAFF và giao diện giữ đúng trạng thái. Lượt chạy kiểm tra nhánh hủy trên trình duyệt, còn nhánh cưỡng bức giao phản hồi hoặc 401 cũ đến Axios sau khi hủy chưa được mô phỏng.

## Ôn tập

1. Vì sao truy vấn STAFF cần cả ID và trạng thái?
2. Vì sao STAFF nhận cùng 404 cho hai trường hợp ngoài phạm vi?
3. `AbortController` và request identity bảo vệ hai tình huống nào?
4. DTO có lợi gì so với trả Entity?
5. Vì sao mở lại modal cần GET mới?

<details>
<summary>Đáp án</summary>

1. MySQL chỉ trả đúng dòng và đúng phạm vi role.
2. Cùng lỗi giúp tránh xác nhận sự tồn tại của dữ liệu bị ẩn.
3. AbortController hủy chờ request. Identity ngăn kết quả đã hoàn thành muộn ghi đè dữ liệu mới.
4. DTO định nghĩa chính xác hợp đồng JSON và độc lập với Entity.
5. Dữ liệu có thể đã thay đổi kể từ lúc tải bảng hoặc mở modal trước đó.

</details>
