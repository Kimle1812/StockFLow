# Task 34 — Tìm kiếm, lọc trạng thái và phân trang nhà cung cấp

Task 34 hoàn thiện luồng danh sách của Phase 4. GET danh sách chuyển từ mảng sang response phân trang. GET chi tiết, POST, PUT và PATCH giữ hợp đồng hiện tại. Schema Flyway vẫn ở V8.

## API và phân quyền

| Tham số GET /api/v1/suppliers | Quy tắc |
| --- | --- |
| keyword | Tối đa 100 code point sau trim. Rỗng tương đương bỏ qua. Tìm chuỗi con trong code, name, phone hoặc email. |
| status | ACTIVE hoặc INACTIVE, phân biệt đúng chữ hoa. Bỏ qua để dùng phạm vi mặc định của vai trò. |
| page | Số nguyên không âm, mặc định 0. |
| size | Từ 1 đến 100, mặc định 10. |
| sort | 400. Thứ tự cố định createdAt DESC rồi id DESC. |

Tham số lặp cho các trường trên hoặc offset vượt Integer.MAX_VALUE trả 400. STAFF mặc định ACTIVE, gửi ACTIVE hợp lệ, gửi INACTIVE trả 403. Query lấy role từ principal. ADMIN được xem cả hai trạng thái.

Danh sách trả `content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`. Trang vượt phạm vi trả 200, content rỗng và metadata vẫn thuộc toàn bộ tập kết quả được phép.

`GET /api/v1/suppliers/statistics` trả tổng toàn cục trong phạm vi vai trò. ADMIN nhận total, active, inactive trong một câu aggregate. STAFF đếm ACTIVE và chỉ nhận total, active. Hai request GET có thể đọc hai snapshot khác nhau nếu có ghi đồng thời.

## Database và backend

`SupplierQuery.parse` chuẩn hóa và xác thực query. Nó escape `!`, `%` và `_` theo thứ tự trước khi bọc keyword bằng hai dấu phần trăm. JPQL truyền giá trị qua parameter binding và khai báo `ESCAPE '!'`. Nhóm OR tìm kiếm nằm trong ngoặc bên dưới điều kiện trạng thái. MySQL dùng collation utf8mb4_unicode_ci hiện có và giữ nguyên văn bản nhập từ Java.

`SupplierRepository.search` dùng Spring Data Pageable để đưa LIMIT/OFFSET xuống MySQL. COUNT dùng cùng predicate. ID giảm dần phân xử khi created_at trùng nhau. API không cần index mới. Tìm chuỗi con `%keyword%` và COUNT có chi phí quét. OFFSET sâu vẫn tốn chi phí đọc và loại bỏ các hàng trước trang được yêu cầu.

## Frontend

`useSupplierList` dùng `useSearchParams` giữ keyword đã áp dụng, trạng thái, trang và kích thước trong URL. State nháp giữ nội dung đang gõ. `useEffect` debounce 350 ms, hủy timer nếu URL hoặc input đổi. Đổi filter, page size hoặc reset áp dụng keyword hiện tại và đặt page về 0.

Hai effect quản lý list và stats độc lập. AbortController hủy request đã lỗi thời. ID request và token phiên được kiểm tra trước khi ghi state. Nút retry chỉ chạy GET phù hợp. Thao tác tạo xác nhận thì giữ filter và về trang đầu. Sửa hoặc đổi trạng thái giữ trang hợp lệ. Nếu trang không còn dữ liệu, UI thay URL về trang hợp lệ cuối cùng rồi gửi một GET phục hồi. Summary lấy từ stats. Table lấy STT theo offset của trang.

## Kết quả kỹ thuật

- Gradle `compileJava`, `test` và `build` thành công trên cấu hình MySQL Test. Có 95 test, 0 lỗi và 0 test bị bỏ qua. Frontend lint, kiểm tra TypeScript và build thành công. Vite vẫn cảnh báo về kích thước chunk.
- Với fixture nhỏ, MySQL `EXPLAIN` chọn quét và filesort cho danh sách ADMIN không lọc trạng thái. Khi lọc trạng thái, MySQL dùng `idx_suppliers_status_created_id`. Tìm chuỗi con vẫn cần kiểm tra các hàng trong phạm vi lọc.
- Development khởi động với Flyway V8. Checksum các bảng và lịch sử Flyway trùng số liệu trước khi chạy. Health Check trả 200. Danh sách và statistics trả 401 nếu thiếu JWT.
- Edge trên MySQL Test xác minh tìm theo bốn trường, debounce, giữ query khi reload, STT ở trang sau, lọc ADMIN, phạm vi STAFF, thống kê độc lập và retry, POST về trang đầu, PUT giữ trang, PATCH phục hồi trang. Một lỗi mạng được mô phỏng sau khi MySQL đã lưu PATCH để kiểm tra UI chỉ gửi lại GET. Ca PATCH 401 đến trễ được mô phỏng tại Axios để kiểm tra phiên STAFF mới tiếp tục hoạt động.
- Edge cũng kiểm tra Back/Forward và giữ một phản hồi GET cũ ở tầng mạng trong lúc chuyển sang truy vấn mới. Giao diện giữ kết quả của truy vấn mới.
- Lượt Edge cuối đọc lại bản ghi vừa sửa trực tiếp từ MySQL Test và quan sát GET giữ nguyên keyword, page và size. Hai lượt trước ghi nhận timeout khi chờ dòng sau PUT dù câu UPDATE đã chạy. Truy vấn dọn dẹp sau lượt cuối xác nhận còn 0 nhà cung cấp và 0 tài khoản thuộc bộ fixture kiểm thử.
- Danh sách và statistics có thể đọc hai snapshot khi có thao tác ghi đồng thời. Các cập nhật hợp lệ tiếp tục theo cơ chế lần ghi cuối thắng. ID trong client dùng JavaScript number, có giới hạn số nguyên an toàn.

## Bài tập Postman trên Test

1. So sánh `?keyword=NCC&page=0&size=5` và page 1. Kiểm tra content, totalElements và thứ tự ID khi cùng ngày tạo.
2. Thử `?keyword=an&status=ACTIVE`, rồi đổi sang token STAFF và thử INACTIVE để thấy 403.
3. Thử keyword chứa `%`, `_` hoặc `!` bằng ô Params. Kiểm tra chúng khớp ký tự thật.
4. Gọi statistics trước và sau đổi filter. So sánh keys của ADMIN và STAFF.
5. Thử `size=101`, page rỗng hoặc lặp status và kiểm tra 400.

## Ôn tập

1. Tại sao cần escape ký tự LIKE?
2. Vì sao điều kiện OR phải nằm dưới phạm vi trạng thái?
3. totalElements khác số dòng trang hiện tại thế nào?
4. Vì sao createdAt cần ID làm tiêu chí phụ?
5. Vì sao thống kê dùng endpoint riêng?

<details>
<summary>Đáp án</summary>

1. Người dùng muốn tìm ký tự họ đã nhập, còn LIKE mặc định coi phần trăm và gạch dưới là wildcard.
2. Điều kiện role phải áp dụng với mọi field. Đặt ngoặc đúng ngăn nhánh OR mở rộng phạm vi.
3. totalElements đếm toàn bộ tập kết quả khớp; content chỉ chứa một trang.
4. Khi trùng thời gian, ID duy nhất tạo thứ tự xác định.
5. Stat mô tả toàn bộ phạm vi được phép, độc lập với filter và trang hiện tại.

</details>
