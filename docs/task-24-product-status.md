# Task 24 — Ngừng kinh doanh và kinh doanh trở lại

ADMIN gửi `PATCH /api/v1/products/{id}/status` với đúng một trạng thái đích. Sản phẩm giữ ID, mã và các trường nghiệp vụ. Trạng thái danh mục hiện tại độc lập với trạng thái sản phẩm. STAFF đọc ACTIVE từ truy vấn và nhận cùng 404 của ID không tồn tại nếu mở chi tiết sản phẩm INACTIVE.

```mermaid
flowchart LR
    A[Nút trạng thái ADMIN] --> B[Xác nhận]
    B --> C[Axios PATCH]
    C --> D[Spring Security và DTO]
    D --> E[Khóa Product theo ID]
    E --> F[No-op hoặc cập nhật status và updatedAt]
    F --> G[200 ProductResponse]
    G --> H[GET danh sách và tính bộ đếm]
```

| File | Thay đổi |
| --- | --- |
| `UpdateProductStatusRequest.java`, `ProductController.java` | Validation chuỗi chính xác, từ chối trường lạ và bind ID từ URL. |
| `Product.java`, `ProductService.java` | Tái sử dụng khóa dòng Product của PUT, xử lý no-op và flush trường thay đổi. |
| `SecurityConfig.java`, `ApiCorsConfig.java`, `RegistrationErrors.java` | Phân quyền PATCH đúng đường dẫn, CORS và lỗi chung. |
| `productApi.ts`, `ProductStatusModal.tsx`, `ProductPage.tsx` | Trạng thái đích có kiểu, nút ADMIN, xác nhận, đăng nhập an toàn theo phiên và làm mới bộ đếm từ GET. |
| `LoginIntegrationTest.java`, `scripts/qa/` | Kiểm thử vòng đời, cạnh tranh, lỗi ghi và hồi quy form sửa trên Test. |

### Giải thích

DTO dùng bộ đọc chuỗi strict trước Bean Validation. `@Pattern` chỉ nhận ACTIVE hoặc INACTIVE; `@JsonAnySetter` ngăn các trường như code và giá lọt vào. `@PatchMapping` định tuyến thay đổi một phần. Trạng thái đích giúp lần gửi lại cùng giá trị trở thành no-op. Service kiểm tra sau khi lấy khóa, nên trả đúng timestamp kể cả khi có request khác vừa chạy.

`PESSIMISTIC_WRITE` tuần tự hóa PUT và PATCH trên cùng dòng. Entity đang được Hibernate quản lý chỉ thay status và updatedAt. `@DynamicUpdate` giới hạn SQL vào các cột dirty. Lỗi ghi làm rollback transaction. Một thao tác ngừng kinh doanh giữ dữ liệu và unique code để có thể phục hồi. Quan hệ với danh mục hiện tại không bị thay đổi.

React dùng `useRef` để chặn hai lần bấm trong cùng lượt sự kiện. Sau khi hoàn tất, callback đối chiếu token và trạng thái mount. Khi PATCH trả 200, giao diện tải lại danh sách để lấy Tag, icon và bộ đếm. Nếu GET lỗi, Thử lại chỉ GET. Nếu mất phản hồi PATCH, giao diện yêu cầu kiểm tra bằng GET vì HTTP bị ngắt không cho biết transaction đã commit hay chưa.

### Bài tập Postman trên Test

Đăng nhập ADMIN rồi lấy ID sản phẩm qua GET. Gửi PATCH INACTIVE, đối chiếu các trường và updatedAt. Lặp request và so sánh timestamp. Gọi GET chi tiết với STAFF để thấy 404, rồi PATCH ACTIVE bằng ADMIN và kiểm tra lại bằng STAFF. Dùng một sản phẩm Test và dọn đúng fixture sau khi thực hành.

### Câu hỏi ôn tập

1. Vì sao trạng thái đích làm PATCH có thể lặp mà không đảo nhầm trạng thái?
2. Vì sao PUT và PATCH khóa cùng dòng Product?
3. Trạng thái INACTIVE có làm mã sản phẩm được cấp lại không?
4. Nếu trình duyệt mất phản hồi PATCH, vì sao phải kiểm tra bằng GET?
5. Bộ đếm sau PATCH lấy từ đâu, và vì sao không cộng trừ tại chỗ?
