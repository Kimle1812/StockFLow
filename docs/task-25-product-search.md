# Task 25 — Tìm kiếm sản phẩm

Task 25 bổ sung tìm kiếm một phần theo mã hoặc tên, giữ mảng ProductResponse, thứ tự ngày tạo và ID giảm dần. Tìm kiếm là thao tác chỉ đọc. Bảng products, FK danh mục, unique code, collation và index của Flyway V6 được tái sử dụng.

```mermaid
flowchart LR
  A[Ant Design Input] --> B[Debounce 350 ms và URL]
  B --> C[Axios GET products với JWT]
  C --> D[ProductController và ProductService]
  D --> E[ProductRepository: điều kiện vai trò và LIKE]
  E --> F[MySQL: sản phẩm và danh mục]
  F --> G[React: đối chiếu request và phiên]
  H[GET products/statistics] --> I[Bộ đếm theo phạm vi vai trò]
```

| File hoặc method | Vai trò |
| --- | --- |
| `ProductController.list` | `@RequestParam` lấy keyword tùy chọn từ query string. GET mô tả thao tác đọc, giữ URL có thể lưu và tải lại. |
| `ProductSearchKeyword.containsPattern` | Trim hai đầu, đếm điểm mã Unicode, escape ! rồi % và _, thêm % ở hai đầu cho tìm chuỗi con. |
| `ProductRepository.searchByVisibility` | JPQL viết theo entity và thuộc tính Java. Hibernate sinh SQL, gắn giá trị tham số riêng và fetch join Category trong một truy vấn. |
| `ProductService.list` | Transaction read-only, chọn phạm vi từ principal đã xác thực và ánh xạ kết quả. Với STAFF, ngoặc quanh OR đảm bảo cả hai nhánh mã và tên đều phải thỏa ACTIVE. |
| `ProductService.statistics` | COUNT theo status. Thống kê STAFF có hai trường total và active. Danh sách và thống kê có thể phản ánh hai thời điểm do chạy hai GET. |
| `ProductPage.tsx` | `useSearchParams` lưu từ khóa đã chốt, khôi phục khi reload hoặc Back/Forward. Cleanup xóa timer và abort GET. Ref chứa mã request gần nhất. Callback còn đối chiếu token, bảo vệ khi đổi phiên. |

Trong LIKE, % khớp chuỗi ký tự và _ khớp một ký tự. ESCAPE '!' cho phép tìm cả hai dấu dưới dạng dữ liệu. Parameter binding giữ câu truy vấn cố định ngay cả khi keyword chứa dấu nháy. Với wildcard đứng đầu, B-tree khó xác định điểm bắt đầu của lượt quét. EXPLAIN cho biết kiểu truy cập, index được chọn và kế hoạch join. Dùng tập dữ liệu đại diện trước khi quyết định thêm index.

Mã và tên dùng `utf8mb4_unicode_ci`, nên quy tắc so khớp tiếng Việt đến từ MySQL. Service giữ nguyên dấu và khoảng trắng bên trong. Frontend chờ 350 ms để gom các phím gõ liên tiếp, hiển thị số kết quả từ mảng thật và giữ thống kê riêng. Sau POST, PUT hoặc PATCH, cùng keyword được tải lại cùng bộ đếm. Nút Thử lại của bảng chỉ gửi GET. API hiện trả tất cả kết quả matching, vẫn giữ nguyên contract phục vụ Task 20–24.

### MySQL Test 8.0.45

`Nước`, `nước`, `NUOC` và `nuoc` trả cùng tập sản phẩm thử nghiệm theo từng vai trò. `Đồ` khớp tên chứa `Đồ`. Tìm `do` cho mảng rỗng trong bộ dữ liệu đó. Hai khoảng trắng bên trong keyword được giữ. Bài kiểm thử Hibernate ghi nhận một truy vấn Product, 0 lần fetch Category riêng, 0 UPDATE và dữ liệu sản phẩm giữ nguyên.

| EXPLAIN trên ba sản phẩm Test | Kế hoạch quan sát |
| --- | --- |
| ADMIN danh sách, ADMIN tìm kiếm | MySQL đọc Category rồi nối Product bằng `idx_products_category`. Cả hai kế hoạch dùng bảng tạm và filesort. Điều kiện LIKE áp dụng sau khi nối. |
| STAFF danh sách | `idx_products_status_created_id` giới hạn theo ACTIVE. Kế hoạch nhỏ này dùng hash join, bảng tạm và filesort. |
| STAFF tìm kiếm | `idx_products_status_created_id` giới hạn theo ACTIVE, LIKE lọc tiếp, khóa chính Category phục vụ phép nối. |
| COUNT theo trạng thái | `idx_products_status_created_id` phục vụ COUNT bằng index. |

Đây là kế hoạch với fixture nhỏ. MySQL có thể chọn thứ tự join khác với dữ liệu và phân bố trạng thái khác.

### Kiểm thử

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
$env:STOCKFLOW_QA_PRODUCT_SEARCH = '1'
powershell.exe -NoProfile -File scripts/qa/run-category-status-browser.ps1 -ProductList
```

Integration test kiểm tra lọc theo quyền, tiếng Việt, ký tự LIKE, giới hạn keyword, thứ tự, số query, thống kê và dữ liệu trước/sau. QA Edge lưu ảnh, EXPLAIN và bảng kết quả trong `build/qa/task25-*`. Ba ca Task 24 kiểm tra PATCH bị chặn trước khi đến server, JWT thật hết hạn tại server Test và HTTP 404 sau khi dọn đúng fixture Test đang mở trong modal.

| Lượt nghiệm thu | Kết quả |
| --- | --- |
| Gradle | 71 test, 0 lỗi và 0 bỏ qua. Compile và build thành công. |
| Edge 1366 × 768 | Tìm mã/tên tiếng Việt, debounce, URL và lịch sử, tải lại sau lỗi GET, giữ từ khóa sau POST/PUT/PATCH, GET cũ bị hủy khi đổi từ khóa hoặc logout. Console ADMIN và STAFF đều không ghi nhận lỗi bất thường trong lượt này. |
| REG-T24-01 | CDP chặn PATCH trước khi gửi. UI hướng dẫn tải lại, MySQL giữ ACTIVE. |
| REG-T24-02 | JWT thật hết hạn. PATCH trả 401, ứng dụng về trang đăng nhập và giữ nguyên trạng thái trong MySQL. |
| REG-T24-03 | Xóa đúng fixture Test trong khi modal đang mở. PATCH thật trả 404, phiên ADMIN còn hiệu lực, tải lại chỉ gửi GET. |

Ảnh và kế hoạch SQL của lượt đạt nằm trong `build/qa/task25-ac9ff5cd9802/`. Lượt Edge này chưa chạy riêng tình huống GET tìm kiếm trả 403, GET tìm kiếm ngay sau khi JWT hết hạn, hoặc xóa keyword đúng lúc GET đang chờ. Kiểm thử backend đã gửi JWT hết hạn vào GET tìm kiếm và xác minh 401.

### Ôn tập

1. Tại sao STAFF phải áp dụng ACTIVE cho cả nhánh mã và nhánh tên?
2. Keyword `50%_!` được biến đổi thành pattern gì trước khi bind?
3. Vì sao việc fetch join không làm statistics cần tải danh sách lần thứ hai?
4. AbortController, request ID và token guard bảo vệ các tình huống nào?
5. Sau khi sửa tên khiến sản phẩm không còn khớp, bảng và tổng số thay đổi thế nào?

### Bài tập Postman trên Test

1. Đăng nhập bằng ADMIN Test và lấy danh sách từ `GET /api/v1/products`. Chọn một sản phẩm có tên tiếng Việt và một sản phẩm INACTIVE.
2. Trong tab Params, thay `keyword` lần lượt bằng mã đầy đủ, một phần mã, tên đầy đủ và một phần tên tiếng Việt. So sánh các ID trả về. Dùng một từ khóa không khớp và xác minh HTTP 200 với `[]`.
3. Tìm `_` hoặc `%` trong tập dữ liệu có ký tự này. Đối chiếu mã hoặc tên từng kết quả để kiểm tra so khớp theo nghĩa đen.
4. Tìm đúng mã của sản phẩm INACTIVE bằng ADMIN rồi dùng STAFF tìm lại. Thử thêm query `role=ADMIN` với phiên STAFF và so sánh hai kết quả.
5. Với mỗi vai trò, đọc `GET /api/v1/products/statistics` trước và sau khi đổi từ khóa. Kiểm tra bộ đếm giữ nguyên nếu dữ liệu không đổi và trường `inactive` chỉ có ở ADMIN.

Khi mở rộng, thêm điều kiện lọc vào truy vấn cùng điều kiện quyền. Giữ thứ tự ổn định khi thay mảng bằng contract phân trang ở Task 27.
