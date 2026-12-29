# Task 23 — Chỉnh sửa sản phẩm

ADMIN chỉnh sửa sản phẩm ACTIVE hoặc INACTIVE qua `PUT /api/v1/products/{id}`. Các trường được phép sửa gồm tên, danh mục, đơn vị, giá nhập tham chiếu, giá bán và mô tả. ID, mã, trạng thái, ngày tạo và thứ tự danh sách giữ nguyên. Task 23 dùng lại V5 và V6.

```mermaid
flowchart LR
    A[Chỉnh sửa trên dòng bảng] --> B[GET chi tiết mới]
    B --> C[ProductFormModal]
    C --> D[PUT theo ID]
    D --> E[Spring Security ADMIN và validation]
    E --> F[Khóa dòng Product]
    F --> G[Khóa Category đích nếu đổi]
    G --> H[So sánh, dirty checking, commit]
    H --> I[200 và GET lại danh sách]
```

| File | Thay đổi |
| --- | --- |
| `UpdateProductRequest.java` | DTO chỉ nhận các trường được sửa, dùng lại chuẩn hóa và bộ đọc kiểu strict. |
| `ProductController.java`, `ProductService.java`, `ProductRepository.java`, `Product.java` | PUT, khóa dòng và cập nhật trên entity Hibernate đang quản lý. |
| `ProductResponse.java` | `categoryStatus` tùy chọn trên GET chi tiết khi ADMIN yêu cầu để điền form. |
| `SecurityConfig.java`, `ApiCorsConfig.java`, `RegistrationErrors.java` | Quyền PUT theo đường dẫn, CORS và validation theo field. |
| `ProductPage.tsx`, `productApi.ts`, `EditProductModal.tsx`, `CreateProductModal.tsx` | Nút sửa ADMIN, tải GET mới, chia sẻ form và xử lý trạng thái lưu. |
| `LoginIntegrationTest.java`, `scripts/qa/` | Kiểm thử transaction, quyền, cạnh tranh và các trạng thái UI. |

`@PutMapping` cập nhật toàn bộ nhóm trường của một sản phẩm lấy ID từ URL. POST tạo bản ghi mới. PATCH áp dụng thay đổi một phần và thuộc các nghiệp vụ riêng. DTO không bind các trường hệ thống, giúp tránh mass assignment, tức client gửi thêm trường để sửa dữ liệu ngoài quyền.

`ProductRepository.lockById` chọn đúng dòng Product theo PK và không nối Category trong truy vấn khóa. Hibernate quản lý entity trong transaction. Dirty checking phát hiện các trường thay đổi rồi flush SQL. Với entity detached, thay đổi nằm ngoài persistence context nên Hibernate không tự đồng bộ theo cách này. Giữ cùng danh mục cho phép sửa sản phẩm dù danh mục hiện tại INACTIVE. FK chỉ bảo đảm danh mục tồn tại. Khi chuyển sang đích khác, service khóa dòng đích và kiểm tra ACTIVE sau khi lấy khóa.

So sánh `BigDecimal.compareTo` để coi 3000, 3000.0 và 3000.00 tương đương. Request no-op không ghi và giữ `updatedAt`. Mỗi lần PUT khóa Product trước, rồi mới khóa một Category đích nếu cần. Các request cùng sản phẩm chạy theo thứ tự khóa. Last successful write wins là giới hạn MVP vì người dùng vẫn có thể gửi form mở từ một bản cũ. Optimistic locking hoặc precondition sẽ phát hiện trường hợp đó bằng phiên bản. Giá nhập tham chiếu trên sản phẩm độc lập với giá vốn hoặc lịch sử nhập kho.

`EditProductModal` gọi GET trong useEffect và hủy bằng AbortController khi unmount. Form chung nhận `initialValues` sau khi đã có bản ghi mới. `setFieldValue` và `setFields` xóa hoặc báo lỗi mục danh mục khi đích bị ngừng mà vẫn giữ trường còn lại. `useRef` chặn submit lặp trong cùng chu kỳ render. PUT 200 làm UI tải lại danh sách. Khi GET lỗi, retry chỉ GET. Khi mất phản hồi PUT, nút kiểm tra gọi GET chi tiết để đối chiếu và yêu cầu mở lại bản mới nếu dữ liệu khác, tránh tự động ghi đè.

## Bài tập Postman trên Test

Đăng nhập ADMIN Test, lấy ID và `updatedAt` qua GET chi tiết. PUT với tên/đơn vị/giá mới và so sánh ID, code, status, createdAt. PUT lại cùng dữ liệu với giá khác cách viết thập phân và đối chiếu updatedAt. Giữ một danh mục INACTIVE hiện tại, sau đó thử chuyển sang một INACTIVE khác để nhận 409. Gọi PUT với STAFF để kiểm tra 403. Chỉ tạo và dọn fixture trong schema Test.

## Câu hỏi ôn tập

1. Vì sao ID nằm ở URL và mã sản phẩm không xuất hiện trong request PUT?
2. Vì sao service khóa Product trước và chỉ khóa Category khi đổi?
3. Khóa dòng giúp gì và vì sao form cũ vẫn có thể ghi đè?
4. Vì sao `BigDecimal.compareTo` giúp nhận biết no-op chính xác hơn `equals`?
5. Giao diện xử lý thế nào nếu PUT đã commit nhưng GET tải lại hoặc phản hồi PUT bị mất?

Task 24–28 có thể dùng lại lớp API, form chỉnh sửa, phân quyền, kiểm tra kiểu và cơ chế khóa theo PK. Cảnh báo bundle Vite và giới hạn form cũ được ghi nhận trong [nợ kỹ thuật](technical-debt.md).

## Kiểm thử backend và build

| Nhóm | Kết quả thực tế |
| --- | --- |
| Gradle | Compile, test và build qua. 65 test, 0 lỗi, 0 bỏ qua. |
| Quyền, dữ liệu và mã HTTP | MySQL Test xác nhận ADMIN sửa được ACTIVE/INACTIVE, STAFF nhận 403, phiên sai nhận 401, ID/payload sai nhận 400, sản phẩm hoặc danh mục thiếu nhận 404, đích INACTIVE nhận 409. |
| Trường bất biến và no-op | Giữ số dòng, thứ tự, ID, mã, trạng thái và ngày tạo. Request tương đương giữ updatedAt và Hibernate ghi nhận 0 lần update entity Product. |
| Cạnh tranh | Hai PUT cùng ID chạy tuần tự. PUT chờ khóa danh mục rồi thấy trạng thái vừa commit, hoặc nhận 500 chung khi khóa Product hết thời gian chờ. Dữ liệu giữ nguyên sau lỗi. |
| SQL khóa | Hibernate phát `SELECT … FROM products p1_0 WHERE p1_0.id=? FOR UPDATE`. Câu khóa Product không có JOIN. |
| Frontend | Lint và build qua. Vite vẫn cảnh báo bundle vượt 500 kB. |

## Edge

| Trường hợp | Kết quả |
| --- | --- |
| Dữ liệu mới và hủy bản nháp | GET khi mở form, mã chỉ đọc, trạng thái chỉ đọc, Save vô hiệu khi chưa đổi, xác nhận bỏ thay đổi mà không phát sinh PUT. |
| Danh mục | Sửa được sản phẩm giữ danh mục INACTIVE, kể cả khi schema Test không có lựa chọn ACTIVE. Danh mục đích bị ngừng trả 409 và nội dung form giữ nguyên. |
| Sau khi lưu | Bấm lưu liên tục chỉ gửi một PUT. Sau 200 và GET lỗi, retry chỉ GET. Modal chi tiết đọc được tên mới. |
| Mất phản hồi và đổi phiên | PUT đã commit được xác minh qua GET. Phản hồi cũ đến sau logout và login STAFF không hiện toast của ADMIN. |
| Phân quyền và giao diện | ADMIN có nút sửa, STAFF chỉ có nút xem. Console không ghi nhận lỗi bất thường trong kịch bản. |

[Ảnh form giữ danh mục INACTIVE](../build/qa/task23-dff9d41249dc/product-edit-inactive-category.png) · [Ảnh lưu thành công](../build/qa/task23-dff9d41249dc/product-edit-success.png) · [Bằng chứng Edge](../build/qa/task23-dff9d41249dc/task23-evidence.json).

Chưa chạy riêng trên Edge trường hợp GET nạp form lỗi rồi Retry, hoặc đổi nhanh giữa hai bản ghi trong lúc GET đang chờ. Bộ test backend kiểm tra quyền JWT và lỗi không tìm thấy sản phẩm. Form chỉnh sửa hủy GET khi unmount và modal mới có khóa theo ID.

Lượt hồi quy Edge sau khi dùng chung form đã qua chi tiết sản phẩm và các ca tạo đã có, gồm danh mục nhiều trang, danh mục đổi trạng thái khi đang nhập, GET lỗi sau khi POST thành công và đổi phiên khi POST còn chờ. [Bằng chứng hồi quy](../build/qa/task22-31059dee1184/task22-evidence.json).

## Development và Git

Development kết nối `stockflow_mini` trên MySQL 8.0.45. Dấu đối chiếu của tài khoản, vai trò, bootstrap, danh mục, sản phẩm và lịch sử Flyway trùng khớp trước và sau khi cập nhật ứng dụng. Schema vẫn ở V6. Test sau khi dọn fixture còn 0 sản phẩm, 0 danh mục và 0 tài khoản.

Backend chạy cổng 8080, PID 26012. Frontend chạy cổng 5173, PID 22136. [Login](http://127.0.0.1:5173/login) · [Sản phẩm ADMIN](http://127.0.0.1:5173/admin/products) · [Sản phẩm STAFF](http://127.0.0.1:5173/staff/products) · [Health](http://127.0.0.1:8080/api/v1/health).

HEAD `0989174`. Commit đề xuất `feat(product): implement fullstack product update`.
