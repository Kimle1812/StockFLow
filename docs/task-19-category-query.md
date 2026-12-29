# Task 19 — Tìm kiếm, lọc và phân trang danh mục

## Hợp đồng và dữ liệu

`GET /api/v1/categories` trả `CategoryPageResponse` ngay cả khi gọi bằng URL mặc định. Màn hình React, integration test và script Edge dùng `content`. Các response POST, PUT và PATCH tiếp tục trả bản ghi đơn. `GET /api/v1/categories/statistics` phục vụ bộ đếm theo quyền. Tổng thống kê và `totalElements` trả lời hai câu hỏi khác nhau: có bao nhiêu danh mục được phép xem và có bao nhiêu danh mục khớp truy vấn hiện hành. Xem [đặc tả API](api-specification.md).

Flyway V5 định nghĩa bảng InnoDB, khóa chính ID, unique mã/tên, CHECK trạng thái, `DATETIME(6)` và hai index hỗ trợ sắp xếp. MySQL Test dùng `utf8mb4_unicode_ci`. Các ca `đồ uống`, `uống` và chuỗi con không dấu `uong` đều khớp tên “Đồ uống”. Đo trực tiếp trên MySQL 8.0.45 cho thấy `do uong` không khớp tên đó. Xem [kết quả EXPLAIN](database-design.md).

## Backend

- `CategoryController` dùng `@RequestParam` để lấy giá trị thô và `@AuthenticationPrincipal` để lấy người dùng đã xác thực. `CategoryService` chuẩn hóa keyword, kiểm tra enum, số nguyên, kích thước và offset trước khi gọi repository. STAFF luôn được thêm trạng thái ACTIVE trước truy vấn.
- `@Query` trong `CategoryRepository` khai báo JPQL, truy vấn theo thuộc tính entity. Một điều kiện tùy chọn cho trạng thái và một nhóm `code LIKE … OR name LIKE …` xử lý các tổ hợp mà vẫn giữ một repository method. Derived query thuận tiện cho `countByStatus`, còn Specification phù hợp hơn nếu dự án cần nhiều bộ lọc ghép động.
- Parameter binding gửi giá trị keyword qua tham số của truy vấn. `%keyword%` là tìm chuỗi con. Escape `!` giữ nghĩa literal cho `%`, `_` và chính `!`. B-tree thường không tìm theo tiền tố hữu ích khi mẫu bắt đầu bằng `%`.
- `Pageable` mô tả trang, kích thước và thứ tự. `PageRequest.of` tạo triển khai cụ thể. `Sort` sắp xếp `createdAt DESC` rồi `id DESC` để hai hàng cùng thời điểm vẫn có thứ tự nhất quán.
- Hibernate áp dụng giới hạn tương đương `LIMIT size OFFSET page × size`. Phân trang server chỉ trả một phần bảng. Phân trang client cần tải toàn bộ danh sách trước rồi cắt ở trình duyệt. Hai lần GET dùng offset có thể thấy các vị trí dịch chuyển khi có ghi mới.
- `Page<T>` mang content, tổng kết quả và tổng số trang. Spring Data dùng count với cùng điều kiện truy vấn khi cần, hoặc suy ra tổng từ trang ngắn đủ thông tin. `totalPages` làm tròn lên `totalElements / size`. `Slice<T>` cho biết có phần tiếp theo mà không cần cung cấp tổng. Controller trả DTO cố định để frontend độc lập với JSON nội bộ của Spring.

## Frontend

```mermaid
flowchart LR
  A[Search Input] --> B[Debounce 350 ms]
  B --> C[Query state trên URL]
  C --> D[Axios GET]
  D --> E[Spring Security]
  E --> F[CategoryController]
  F --> G[CategoryService]
  G --> H[Repository]
  H --> I[MySQL Search và Count]
  I --> J[CategoryPageResponse]
  J --> K[Ant Design Table]
  K --> L[Pagination]
```

URL giữ keyword, status, page và size. Khi reload hoặc dùng Back/Forward, React đọc lại URL. Chỉ keyword đã debounce mới được ghi vào URL. Bộ lọc hoặc page size chuyển về trang đầu. Giá trị trong URL được kiểm tra trước khi gọi API. Ant Design Pagination hiển thị trang từ 1, còn API và URL bắt đầu từ 0. STT bằng `page × size + index + 1`.

`useState` giữ chuỗi đang gõ. `useEffect` quản lý timer và vòng đời GET. Cleanup hủy timer cũ và gọi `AbortController.abort()` khi query hoặc token đổi. Debounce giảm tần suất gửi request. Cleanup và việc đối chiếu query, phiên, lượt refresh giúp phản hồi cũ không xuất hiện dưới bộ lọc mới. Chỉ số có GET riêng, tải lại khi vào trang, refresh hoặc ghi thành công.

POST đưa danh sách về trang đầu và giữ bộ lọc. PUT/PATCH giữ truy vấn hiện tại. Nếu dữ liệu mới làm trang hiện tại vượt tổng số trang, React chuyển về trang cuối hợp lệ. Khi có thông báo lưu thành công nhưng GET lỗi, nút thử lại chỉ tải dữ liệu. Các thành phần có thể dùng lại cho sản phẩm là quy ước page, DTO ổn định, cơ chế hủy request và cách kiểm thử bằng MySQL Test.

## Kiểm thử

Kiểm tra `TEST_DB_URL` trỏ tới StockFlow Test. Chạy từng nhóm theo thứ tự vì bộ test và Edge dùng chung schema.

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
powershell.exe -NoProfile -File scripts/qa/run-category-status-browser.ps1 -CategoryQuery
```

Script Edge dùng 53 danh mục cho query, một danh mục regression và thêm một danh mục qua modal thật để kiểm tra POST. Các fixture và tiến trình được quản lý trong lượt chạy. Script nằm trong `scripts/qa/`. [Ảnh ADMIN](../build/qa/task19-0c735967bf4b/category-query-admin.png), [ảnh sau khi đổi trạng thái và lùi trang](../build/qa/task19-0c735967bf4b/category-query-filtered.png), [ảnh STAFF](../build/qa/task19-0c735967bf4b/category-query-staff.png) và [EXPLAIN](../build/qa/task19-0c735967bf4b/mysql-explain.txt) là bằng chứng cục bộ. Các ca 403, 404 và JWT hết hạn điều khiển yêu cầu tại ranh giới trình duyệt rồi đọc response từ Spring Boot thật.

| Test ID | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- |
| CAT-QUERY-01–13, 15–34 | Tìm literal, phân quyền, metadata chính xác, validate tham số và sort | Suite MySQL trả đúng dữ liệu, status và metadata, gồm tiếng Việt và ký tự escape | PASS | `categoryQueryPaginatesOrdersAndCountsWithinRole`, `categoryQuerySearchesLiteralCodeAndVietnameseNameWithoutDescription`, `categoryQueryRejectsInvalidParametersAndStatisticsFollowWrites` |
| CAT-QUERY-14 | Dữ liệu tìm kiếm có dấu nháy được xử lý như giá trị | Chuỗi có apostrophe trả danh sách rỗng qua parameter binding | PASS | `categoryQuerySearchesLiteralCodeAndVietnameseNameWithoutDescription` |
| CAT-QUERY-35–38, 40–44 | Quyền phiên, thống kê theo quyền, regression | Suite chạy thật trên MySQL 8.0.45 Test | PASS | `LoginIntegrationTest` và báo cáo Gradle |
| CAT-QUERY-39 | MySQL chặn truy vấn đọc | Hết thời gian chờ trả 500 `SERVER_ERROR` với hợp đồng lỗi an toàn. Truy vấn hoạt động lại sau khi nhả khóa. | PASS | `categoryQueryReturnsSafeErrorWhenMySqlReadIsBlocked` |
| Build | Backend compile, test, build; frontend lint, build | 56 test backend qua, frontend có cảnh báo bundle trên 500 kB | PASS | `build/test-results/test` và kết quả npm |
| FE-QUERY-01–14, 16–17, 20–32, 36–38 | Luồng đọc, bộ lọc, phân trang, hủy truy vấn cũ, phục hồi trang, giữ URL, refresh sau ghi và các ca Task 18 | Edge xác nhận debounce, GET cũ bị hủy khi đổi query và logout, POST vẫn báo thành công khi danh mục mới bị lọc, PUT làm dòng rời kết quả và PATCH tự lùi trang. Backend trả 401, 403 và 404 thật khi QA chỉnh JWT hoặc đường dẫn PATCH ở ranh giới trình duyệt. | PASS | `build/qa/task19-0c735967bf4b/category-query-result.txt` |
| FE-QUERY-15, 18–19, 33–35 | Danh sách rỗng, lỗi tải, retry GET và các modal cũ | Regression Edge kiểm tra STAFF thấy đúng thông báo khi không có dòng được phép xem, lỗi mạng, thử lại GET, mở và hủy modal thêm/sửa, đổi trạng thái qua API | PASS | Lượt Edge regression trong `build/qa/task18-5ca352934ba4/` |

Các ca 401/403/404 trên Edge thực hiện qua PATCH; suite MySQL kiểm tra quyền và lỗi tham số trên GET. Edge chưa tách riêng biến thể đổi trang hoặc đổi trạng thái lọc trong lúc GET đang chờ, và chưa thu riêng log Browser Console. Hai biến thể này được ghi nhận là NOT VERIFIED.

## Bài tập Postman

1. Đăng nhập ADMIN vào ứng dụng trỏ tới MySQL Test, giữ JWT trong biến Postman cục bộ.
2. Gọi `GET /api/v1/categories`, rồi thử `?page=0&size=5` và `?page=1&size=5`. So sánh content và totalElements.
3. Tìm bằng `keyword`, thử riêng `status=ACTIVE`, `status=INACTIVE` rồi kết hợp keyword với từng trạng thái.
4. Gửi `page=-1` và xác nhận 400.
5. Đăng nhập STAFF, tìm từ khóa khớp cả hai trạng thái. Gửi `status=INACTIVE` để kiểm tra 403, rồi gọi lại GET mặc định bằng cùng phiên. So sánh `/categories/statistics` giữa hai tài khoản.

## Câu hỏi ôn tập

1. Vì sao `totalElements` có thể khác tổng danh mục trên trang?
2. Vì sao count phải dùng cùng nhóm điều kiện trạng thái và keyword với content?
3. Điều gì xảy ra nếu người dùng nhập `_` mà repository không escape?
4. Vì sao dùng thêm ID sau createdAt và vì sao vẫn có thể dịch trang khi ghi đồng thời?
5. Debounce và AbortController giải quyết hai vấn đề khác nhau thế nào?
