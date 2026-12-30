# Task 39 — Tìm kiếm, lọc và phân trang nhân viên

ADMIN mở **Nhân viên** tại `/admin/accounts`. Một từ khóa có thể khớp một phần tên, email hoặc số điện thoại. Bộ lọc trạng thái và tổng kết quả áp dụng cho toàn tập STAFF phù hợp. Năm thẻ thống kê tính toàn bộ STAFF.

## Hợp đồng API

`GET /api/v1/admin/staff-accounts` giữ mặc định page 0, size 10 và thứ tự ID giảm dần. `keyword` bỏ khoảng trắng ở hai đầu, tối đa 100 điểm mã Unicode. Alias `search` tương thích với các caller cũ và giữ giới hạn 254. Gửi đồng thời cả hai trả 400. Status chỉ nhận bốn tên enum chữ hoa. Bỏ status để lấy tất cả. Size hợp lệ từ 1 đến 100. Tham số rỗng cho status/page/size, tham số lặp, sort tuỳ ý và offset vượt phạm vi trả 400 `INVALID_FILTER`.

Response giữ `items`, `total`, `page`, `size` và thêm `totalPages`, `first`, `last`. Trang ngoài phạm vi trả 200 với `items: []` và tổng đúng. Statistics và các API ghi giữ hợp đồng hiện tại.

## SQL và điều kiện tìm kiếm

`StaffAccounts.list` kiểm tra tham số trước khi gọi repository trong transaction chỉ đọc. SQL join `users.role_id` với `roles.id` và áp dụng điều kiện STAFF, trạng thái rồi nhóm OR của ba trường. JPQL bind tham số vào `LOCATE`, vốn tìm chuỗi theo nghĩa đen nên %, _ và ! không thành wildcard. MySQL dùng collation của cột để so sánh. Ví dụ cụ thể cần kiểm thử trước khi suy rộng sang mọi ký tự tiếng Việt. Index role hỗ trợ thu hẹp tập STAFF. Substring cần kiểm tra chuỗi trong phạm vi đó. LIMIT/OFFSET sâu và COUNT vẫn có chi phí.

## React và vòng đời request

`useStaffQuery` dùng URL làm nguồn cho keyword, status, page, size và state riêng cho nội dung đang gõ. Effect debounce 350 ms với cleanup. Chọn trạng thái áp dụng nội dung đang gõ ngay. Đổi keyword, status hoặc size quay về trang đầu. Reset xóa filter và giữ size. Reload và Back/Forward đọc lại URL. Trang sai trong URL được chuẩn hóa trước khi gọi API.

Danh sách dùng AbortController, request ID và token. Kết quả được gắn với truy vấn và lượt refresh. Statistics tải độc lập. Sau tạo, trang về đầu và giữ bộ lọc. Sau sửa hoặc đổi trạng thái, trang giữ nguyên nếu hợp lệ. Nếu hết dòng, page recovery tự điều chỉnh một lần. Những modal hiện hành dùng GET để đối chiếu mutation mất phản hồi.

## Thực hành Postman trên Test

1. Gọi danh sách với JWT ADMIN và thử keyword chứa một phần tên, email hoặc số điện thoại.
2. Thêm status, đổi size 5 và gọi page 0, page 1. So sánh ID và tổng.
3. Thử một keyword có %, _ và !. Đối chiếu ký tự thật trong dữ liệu.
4. So endpoint statistics trước và sau khi đổi bộ lọc.
5. Gửi size=101, page âm và status=ALL. Dùng JWT STAFF để kiểm tra quyền.

## Ôn tập

1. Vì sao điều kiện role nằm bên ngoài OR?
2. Vì sao chọn LOCATE thay cho LIKE ở đây?
3. Vì sao thứ tự dựa trên ID vẫn ổn định khi createdAt trùng?
4. Vì sao list và statistics dùng hai endpoint?
5. Sau một PATCH làm mất hàng cuối của trang, UI đọc lại dữ liệu theo trình tự nào?

**Đáp án:** Điều kiện role phải áp dụng cho mọi nhánh tìm kiếm. LOCATE so chuỗi theo nghĩa đen. ID là duy nhất. Tổng lọc và tổng toàn cục có phạm vi khác nhau. UI tải lại query hiện tại, dùng metadata mới để chuyển về trang cuối hợp lệ rồi tải một lần nữa.

## Trạng thái kiểm thử

- Frontend lint, TypeScript và Vite build PASS. Vite vẫn cảnh báo kích thước chunk.
- Kiểm tra cú pháp Node và biên dịch Java ngoại tuyến các file thay đổi PASS. Biên dịch ngoại tuyến dùng classpath có sẵn và có cảnh báo annotation JUnit; kết quả này chưa thay cho Gradle hoặc MySQL.
- PowerShell chưa phản hồi ngay cả với lệnh kiểm tra tối thiểu. Chưa xác minh bước nạp cấu hình, đo fingerprint và chạy Gradle/Edge trên MySQL Test. Health của tiến trình Development đang chạy trả 200. Bản Task 39 chưa được khởi động trên Development.
- Các ca SQL/EXPLAIN, dữ liệu Test, hồi quy bổ sung Task 37–38 và nghiệm thu trình duyệt của Task 39 còn NOT VERIFIED.

### Lượt kiểm tra recovery

CMD và Java 17.0.12 phản hồi. Windows PowerShell timeout ở lệnh in chuỗi, cả khi chạy thông thường, bỏ profile và chỉ dùng đường dẫn module cục bộ. Mỗi probe có giới hạn 6 giây. PowerShell 7 không có trên PATH. Cấu hình VS Code đã kiểm tra không đặt profile mặc định cho Windows. Workspace ghi được, file cấu hình và cache đọc được. C còn khoảng 1.917 MiB, D khoảng 52.621 MiB ở thời điểm kiểm tra.

Blocker xuất hiện trước khi nạp cấu hình StockFlow. Chưa xác định được nguyên nhân bên trong PowerShell hoặc liệu có tái hiện trong terminal tương tác của người dùng. Đã chạy lại lint và Vite build qua CMD, gồm TypeScript. Dừng ở bước recovery trước khi chạy Gradle, truy cập MySQL hoặc thay tiến trình Development.
