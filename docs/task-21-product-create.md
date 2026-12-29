# Task 21 — Thêm sản phẩm

ADMIN có thể thêm sản phẩm từ trang Sản phẩm. Modal sử dụng GET danh mục với `status=ACTIVE`, tối đa 20 dòng mỗi lượt, có tìm kiếm và **Tải thêm**. Backend kiểm tra danh mục ngay trong transaction POST. Tái sử dụng bảng products từ V6.

```mermaid
flowchart LR
    A[Modal] --> B[GET danh mục ACTIVE]
    A --> C[POST Product]
    C --> D[Spring Security ADMIN]
    D --> E[DTO và Bean Validation]
    E --> F[Khóa dòng danh mục]
    F --> G[INSERT MySQL và unique code]
    G --> H[201 ProductResponse]
    H --> I[GET danh sách và bộ đếm]
```

| File | Vai trò |
| --- | --- |
| `CreateProductRequest.java` | Chuẩn hóa chuỗi, kiểm tra kiểu JSON, Bean Validation, giới hạn giá và từ chối trường lạ. |
| `ProductController.java`, `ProductService.java`, `Product.java`, `ProductRepository.java` | Nhận POST, xác minh danh mục, tạo ACTIVE và lưu trong transaction. |
| `CategoryRepository.java`, `Category.java` | Cho module product dùng lại truy vấn khóa danh mục và đọc trạng thái. |
| `ProductCreationException.java`, `RegistrationErrors.java` | Trả lỗi theo field và giữ hợp đồng chung. |
| `SecurityConfig.java`, `ApiCorsConfig.java` | Quyền POST đúng đường dẫn và preflight. |
| `CreateProductModal.tsx`, `ProductPage.tsx`, `productApi.ts` | Form, dropdown, lỗi theo field, POST và tải lại danh sách. |
| `LoginIntegrationTest.java`, `scripts/qa/product-list-browser.mjs` | Fixture MySQL Test và luồng trình duyệt. |

`@Valid` kích hoạt kiểm tra annotation sau khi Jackson đọc DTO. Deserializer cục bộ từ chối kiểu JSON sai mà không đổi thiết lập toàn ứng dụng. InputNumber dùng stringMode và Backend dùng BigDecimal xuyên suốt. `@Digits` chặn giá vượt V6 trước INSERT. Entity gán timestamp UTC và ACTIVE.

`@Transactional` bao trùm từ khóa danh mục tới lưu. Nếu thao tác ngừng sử dụng giữ khóa trước, create chờ và thấy INACTIVE sau commit. Nếu create giữ khóa trước, nó lưu sản phẩm ACTIVE rồi mới cho thao tác cập nhật danh mục tiếp tục. Luồng lấy một khóa danh mục theo PK rồi ghi bảng products, tránh vòng chờ nhiều danh mục. Unique pre-check giúp báo lỗi sớm; unique index là lớp quyết định khi hai request cùng mã.

`useEffect` và AbortController hủy truy vấn danh mục cũ. `useRef` ngăn submit lặp trong cùng lượt sự kiện và ngăn callback cũ tác động lên phiên mới. Khi mất phản hồi POST, modal giữ dữ liệu và yêu cầu kiểm tra danh sách trước khi gửi lại. Nếu nhận 201, UI xác nhận đã lưu và chỉ gửi GET để cập nhật bảng. Retry khi GET lỗi cũng chỉ gửi GET.

## Bài tập Postman trên Test

Đăng nhập ADMIN Test, gọi GET categories với status ACTIVE, lấy ID rồi POST products với mã riêng và giá 0 hoặc 12.34. Gọi lại với cùng mã để quan sát 409, thử categoryId hợp lệ nhưng INACTIVE để quan sát lỗi theo field. Lặp POST với STAFF để kiểm tra 403 và dùng GET xác nhận STAFF vẫn thấy sản phẩm ACTIVE. Dọn fixture đã tạo trên Test sau bài tập.

## Câu hỏi ôn tập

1. Vì sao frontend lọc ACTIVE nhưng service vẫn phải khóa và kiểm tra danh mục?
2. Vì sao existsByCode không bảo đảm hai request đồng thời chỉ ghi một dòng?
3. BigDecimal và stringMode giúp giữ chính xác giá như thế nào?
4. Điều gì xảy ra khi POST đã commit nhưng trình duyệt mất phản hồi?
5. Vì sao request không nhận status, createdAt và updatedAt?

## Bằng chứng kiểm thử

| Nhóm | Kết quả |
| --- | --- |
| MySQL Test | 201/403/401, chuẩn hóa, giá 0 và giá tối đa, mã trùng ở cả hai trạng thái, validation kiểu JSON, 404 danh mục thiếu, 409 danh mục INACTIVE và một 201/một 409 khi tạo đồng thời. |
| Khóa MySQL | Create chờ thao tác ngừng danh mục commit và từ chối danh mục đã ngừng. Ca giữ khóa đến hết timeout trả 500 chung và để lại 0 sản phẩm ghi dở. |
| Build và hồi quy | Gradle compile/test/build qua với 62 test, 0 lỗi, 0 bỏ qua. Frontend lint/build qua với cảnh báo bundle hiện có. Sau kiểm thử, Test còn 0 sản phẩm, 0 danh mục và 0 tài khoản fixture. |
| Edge 1366 × 768 | ADMIN mở form, tải danh mục thật, hủy và mở lại, tạo và refresh, bấm lặp chỉ gửi một POST, lỗi trùng mã giữ dữ liệu, GET xác nhận sau khi mất phản hồi POST, STAFF xem bản ghi mới và không có nút tạo. |
| Console | Không ghi nhận lỗi runtime bất thường trong lượt chạy. Ba POST gồm một lần tạo, một lần thử trùng và một lần tạo bị ngắt phản hồi sau commit. |
| Chưa kiểm thử riêng qua Edge | Tải thêm với nhiều trang danh mục, danh mục vừa bị ngừng trong lúc form mở, GET danh sách lỗi ngay sau 201 và logout khi POST đang chờ. |

[Modal ADMIN](../build/qa/task20-95a041c73e6d/products-create-modal.png) · [Tạo thành công](../build/qa/task20-95a041c73e6d/products-create-success.png) · [Danh sách STAFF](../build/qa/task20-95a041c73e6d/products-staff.png) · [Console và Network](../build/qa/task20-95a041c73e6d/product-browser-evidence.json).

## Development

Development dùng `stockflow_mini` với Flyway V6. Dấu đối chiếu của tài khoản, vai trò, bootstrap, danh mục, sản phẩm và Flyway history khớp trước/sau restart. Kiểm tra CORS POST và Axios trỏ đúng Backend đã qua. [Đăng nhập](http://127.0.0.1:5173/login) · [ADMIN](http://127.0.0.1:5173/admin/products) · [STAFF](http://127.0.0.1:5173/staff/products).

Backend lắng nghe cổng 8080 với PID 6116, Health trả UP và POST ẩn danh trả 401. Frontend lắng nghe cổng 5173 với PID 12752. Đã gửi lệnh mở Edge tới trang Login.

Task 22 có thể dùng lại Product Entity, ProductResponse và lớp productApi. Cảnh báo bundle Vite và việc tải toàn bộ sản phẩm hiện có được giữ trong phạm vi Task 21; không chặn luồng xem chi tiết Task 22.
