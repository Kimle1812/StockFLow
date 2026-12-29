# Task 27 — Phân trang và sắp xếp sản phẩm

```mermaid
flowchart LR
  A[ProductPage và URL] --> B[Axios GET products]
  B --> C[ProductController và ProductPagination]
  C --> D[ProductService áp dụng quyền]
  D --> E[ProductRepository: JPQL và Pageable]
  E --> F[MySQL: SELECT giới hạn + COUNT khi cần]
  F --> G[ProductPageResponse]
  G --> H[Table, STT, khoảng kết quả và Pagination]
```

| Thành phần | Vai trò |
| --- | --- |
| `ProductPagination.parse` | Kiểm tra số nguyên và offset bằng phép nhân long. Từ chối sort lặp hoặc ngoài whitelist. Tạo `PageRequest` với ID giảm dần làm tie-breaker. |
| `ProductRepository.searchByVisibility` | Dùng cùng điều kiện cho SELECT và COUNT. SELECT fetch join Category nhiều-một để tránh N+1. COUNT bỏ fetch join. |
| `ProductService.list` | Áp dụng phạm vi STAFF trước khi query, dùng transaction read-only rồi ánh xạ Page qua ProductResponse. |
| `ProductPageResponse.from` | Giữ metadata và contract JSON ổn định, kể cả trang vượt phạm vi. `Page` có tổng, khác với `Slice` chỉ biết có trang tiếp hay không. |
| `ProductPage.tsx` | Đổi trang hiển thị 1-based sang API 0-based. Dùng metadata của trang đã xác minh để tính STT và khoảng kết quả. |
| `CreateProductModal.tsx` | Nếu mất phản hồi POST, ADMIN kiểm tra mã chính xác với GET chuyên biệt. Mã có thể nằm ngoài trang hiện tại. |

Offset là số dòng MySQL bỏ qua, bằng page × size. Sort ổn định dùng ID để quyết định thứ tự khi trường chính bằng nhau. Offset vẫn có thể dịch sản phẩm giữa các trang nếu có thao tác ghi xen giữa hai GET. LIKE có wildcard đầu và một số sort có thể tốn nhiều công hơn, nên đọc EXPLAIN trên dữ liệu đại diện trước khi đổi index. Task này dùng Flyway V6 và index hiện có.

EXPLAIN trên fixture 27 sản phẩm dùng `idx_products_category` trong các kế hoạch danh sách, kết hợp bộ lọc và COUNT đã đo. Truy vấn sort theo tên và một số truy vấn hợp nhất có filesort. COUNT theo cùng phạm vi lọc không cần sort. Quyết định của optimizer trên dữ liệu lớn có thể khác.

URL giữ keyword, categoryId, status, page, size và sort. Keyword giữ debounce 350 ms. Select áp dụng ngay cùng keyword đang nhập, hủy timer và giữ bản nháp đến khi URL mới có hiệu lực. Điều này tránh một lượt GET với tổ hợp cũ trong lúc React Router đang điều hướng. Giữ AbortController, mã request và token guard của Task 26. Sau POST quay về page 0. PUT/PATCH giữ page, tự thay URL về trang cuối tối đa một lần nếu dữ liệu thay đổi. Thống kê và options tải riêng, không tải lại theo page hoặc sort.

### Kiểm thử và bài tập

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
$env:STOCKFLOW_QA_PRODUCT_PAGE = '1'
powershell.exe -NoProfile -File scripts/qa/run-category-status-browser.ps1 -ProductList
```

### Kết quả thực tế

| Hạng mục | Kết quả |
| --- | --- |
| Gradle và MySQL Test | 73 bài kiểm thử, 0 lỗi và 0 bỏ qua. SQL Hibernate có `limit ?` và `limit ?,?`. COUNT dùng cùng quyền và điều kiện lọc, không fetch join. |
| Edge 1366 × 768 | Phân trang ADMIN/STAFF, STT liên tục, đổi kích thước, sắp xếp tên và giá bán, Reload và Back/Forward. Hủy request trang cũ khi đổi nhanh. |
| Mutation | POST quay về trang đầu. PUT giữ trang hợp lệ. PATCH làm rỗng trang cuối đưa về trang cuối mới. Khi mất phản hồi POST đã commit, GET theo mã xác nhận kết quả và không gửi lại POST. |
| REG-T26-01/02/03 | Hủy GET danh mục hoặc trạng thái cũ khi đổi lựa chọn. Thao tác Select trong 350 ms chỉ phát sinh một GET kết hợp. |
| REG-T26-04/05 | Hai phản hồi thống kê và options ADMIN bị giữ qua lúc logout. Các request ADMIN bị hủy và STAFF chỉ nhận dữ liệu theo phạm vi của STAFF. |

Lượt đạt nằm trong `build/qa/task27-9854e15245ef/`, gồm 11 EXPLAIN, ảnh và kết quả Edge. Console ADMIN và STAFF không ghi nhận lỗi bất thường. Chưa chạy riêng trên Edge mọi lựa chọn sort và size=50, cặp sort chậm nhanh, đổi size giữa hai GET, PUT làm rỗng trang cuối, hoặc GET phân trang gặp JWT hết hạn và 403. Các test backend đã kiểm tra các tiêu chí sort hợp lệ và việc từ chối phiên hoặc quyền bất hợp lệ.

Trên Postman Test, dùng ADMIN gọi danh sách mặc định rồi gọi `?page=1&size=5&sort=sellingPrice,asc`. So sánh content, các cờ và tổng. Thử nhiều dòng cùng giá để thấy ID giảm dần. Dùng STAFF lặp lại cùng bộ lọc và kiểm tra tổng chỉ đếm ACTIVE. Gửi page lớn nhưng hợp lệ để thấy content rỗng cùng tổng giữ nguyên. Thử size=0 hoặc sort lặp và kiểm tra 400.

1. Vì sao UI hiển thị trang 2 nhưng request gửi page=1?
2. Count query sẽ sai thế nào nếu thiếu điều kiện quyền của STAFF?
3. Khi hai sản phẩm có giá bằng nhau, ID giúp phân trang ra sao?
4. Vì sao tra mã chính xác tốt hơn quét nhiều trang để xác nhận POST?
5. Sau khi PATCH làm trang cuối rỗng, URL và các request thay đổi như thế nào?
