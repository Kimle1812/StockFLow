# Task 26 — Lọc sản phẩm theo danh mục và trạng thái

Task 26 mở rộng GET danh sách từ Task 25. Danh mục, trạng thái và từ khóa có thể dùng riêng hoặc kết hợp. Mảng ProductResponse và thứ tự `createdAt DESC, id DESC` được giữ. Flyway V6, khóa ngoại, index và collation được tái sử dụng.

```mermaid
flowchart LR
  A[Input và Select của ProductPage] --> B[useSearchParams và AbortController]
  B --> C[Axios GET và JWT]
  C --> D[ProductController và ProductFilters]
  D --> E[ProductService áp dụng vai trò]
  E --> F[ProductRepository: AND, LIKE, fetch join]
  F --> G[MySQL và ProductResponse]
  E --> H[Projection danh mục + EXISTS cho STAFF]
  E --> I[COUNT sản phẩm theo trạng thái]
```

| File | Vai trò |
| --- | --- |
| `ProductController.java`, `ProductFilters.java` | Nhận query string qua `@RequestParam`. Bind dạng chuỗi để phân biệt tham số thiếu và tham số rỗng. Validate Long dương và enum chính xác. |
| `ProductService.java`, `ProductFilterException.java` | Quyền lấy từ JWT. Request STAFF có status INACTIVE trả 403. Với trạng thái bỏ trống hoặc ACTIVE, STAFF luôn truy vấn ACTIVE. |
| `ProductRepository.java`, `ProductCategoryOption.java` | Bind dữ liệu vào JPQL và fetch join Category. Category và status kết hợp AND bên ngoài nhóm mã hoặc tên. Projection dropdown giữ metadata tối thiểu. EXISTS dừng ở kiểm tra sự tồn tại và không nhân bản option khi có nhiều sản phẩm. |
| `productApi.ts`, `ProductPage.tsx` | Gửi query qua Axios. URL giữ điều kiện áp dụng, đổi Select dùng từ khóa đang nhập. Cleanup timer và request cũ. Kết quả gắn với query, request và token. |
| `LoginIntegrationTest.java`, `scripts/qa/product-filter-browser.mjs` | Kiểm thử MySQL thật, scope ADMIN/STAFF, validation, EXPLAIN và các ca Edge. |

Danh mục INACTIVE mô tả việc danh mục đã ngừng sử dụng. Sản phẩm ACTIVE trong danh mục đó vẫn hiện theo quyền. Dropdown ADMIN ghi thêm nhãn Ngừng sử dụng. STAFF nhận ID và tên để lọc. Nếu quyền chọn biến mất, UI giữ ID đã chọn và hiển thị **Danh mục đã chọn** để người dùng có thể xóa.

Danh sách, thống kê và dropdown có vòng đời riêng. Khi lưu thành công, tải lại cả ba và giữ URL. Khi GET lỗi, chỉ thử lại lượt đọc tương ứng. Các GET có thể đọc ở các thời điểm khác nhau. Giữ nguyên dữ liệu và quyền của dropdown trong modal Create/Edit.

### Chạy kiểm thử

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
$env:STOCKFLOW_QA_PRODUCT_FILTER = '1'
powershell.exe -NoProfile -File scripts/qa/run-category-status-browser.ps1 -ProductList
```

Script Edge ghi kế hoạch EXPLAIN, ảnh và kết quả dưới `build/qa/task26-*`. EXPLAIN dùng fixture nhỏ để nhận diện index optimizer chọn. Điều kiện LIKE có wildcard đầu vẫn có thể quét nhiều dòng. Đo với dữ liệu đại diện trước khi cân nhắc index ghép mới.

Trên fixture MySQL 8.0.45, lọc chỉ theo danh mục dùng `idx_products_category`. Lọc riêng trạng thái và kết hợp danh mục với trạng thái hoặc từ khóa dùng `idx_products_status_created_id` trong lượt đo. Dropdown STAFF dùng `idx_products_category` khi kiểm tra sản phẩm trong EXISTS. Đây là kế hoạch của dữ liệu Test nhỏ, nên không dùng làm ước lượng hiệu năng production.

| Kiểm tra | Kết quả đã chạy |
| --- | --- |
| Gradle | 72 test, 0 lỗi, 0 bỏ qua. Compile, test và build đạt. Integration test xác nhận filter theo quyền, lỗi 400/403, projection metadata và dữ liệu giữ nguyên sau GET. |
| Edge 1366 × 768 | Bộ lọc kết hợp, Reload và Back/Forward, thống kê và dropdown retry độc lập. POST giữ bộ lọc, PUT đổi danh mục đưa sản phẩm ra khỏi kết quả và retry chỉ GET. PATCH giữ bộ lọc theo cả hai hướng. ADMIN logout hủy GET cũ. STAFF giữ lựa chọn với nhãn trung tính nếu danh mục mất quyền. |
| REG-T25-01 | CDP đưa lỗi 403 vào GET tìm kiếm. UI báo lỗi, giữ phiên và retry chỉ GET. Integration test riêng xác minh 403 thật khi STAFF yêu cầu INACTIVE. |
| REG-T25-02 | JWT do server Test cấp hết hạn. GET tìm kiếm thật trả 401, AuthContext đưa về đăng nhập. |
| REG-T25-03 | GET tìm kiếm bị giữ ở giai đoạn phản hồi. Xóa từ khóa hủy GET cũ, URL và bảng về danh sách đầy đủ. |

Lượt Edge đạt nằm trong `build/qa/task26-549d0f1b8679/`. Console ADMIN và STAFF không ghi nhận lỗi bất thường. Các ca riêng đổi nhanh hai danh mục, đổi nhanh hai trạng thái, đổi Select ngay trong cửa sổ debounce 350 ms và giữ từng GET thống kê hoặc options xuyên qua lần đổi phiên chưa được chạy tách biệt.

### Bài tập Postman

1. Dùng ADMIN Test đọc `/api/v1/products/filter-options/categories` và ghi lại ID của một danh mục có sản phẩm. Thử GET theo danh mục, ACTIVE, INACTIVE và kết hợp với từ khóa.
2. Thử ID sai định dạng và ID dương không có sản phẩm. So sánh HTTP 400 với HTTP 200 và mảng rỗng. Đối chiếu `/statistics` trước và sau khi đổi bộ lọc.
3. Dùng STAFF Test lặp lại bước 1, thử status INACTIVE và xác minh 403. Chọn danh mục INACTIVE còn sản phẩm ACTIVE và kiểm tra kết quả vẫn có sản phẩm hợp lệ.

### Câu hỏi ôn tập

1. Vì sao `categoryId=` và không gửi `categoryId` được xử lý khác nhau?
2. Dấu ngoặc quanh nhóm OR giúp bảo vệ phạm vi STAFF như thế nào?
3. Vì sao dùng EXISTS cho danh mục STAFF? Projection tránh tải những dữ liệu nào?
4. Nếu đang chờ debounce mà chọn trạng thái, vì sao phải áp dụng từ khóa hiện tại cùng trạng thái?
5. Vì sao số kết quả có thể bằng 0 trong khi tổng số sản phẩm vẫn lớn hơn 0?
