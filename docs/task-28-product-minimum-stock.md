# Task 28 — Ngưỡng tồn kho tối thiểu

Ngưỡng là số lượng cấu hình theo đơn vị sản phẩm. Ví dụ sản phẩm tính theo chai và có ngưỡng 20 thì giao diện chi tiết hiển thị **20 chai**. Giá trị 0 hiển thị **Chưa thiết lập ngưỡng**. Quy tắc cảnh báo thực tế sẽ cần dữ liệu tồn kho ở giai đoạn kho.

```mermaid
flowchart LR
  A[Form React] --> B[Axios POST hoặc PUT]
  B --> C[Jackson và Bean Validation]
  C --> D[ProductService]
  D --> E[Product và MySQL minimum_stock]
  E --> F[ProductResponse]
  F --> G[Danh sách phân trang và chi tiết]
```

| File | Vai trò |
| --- | --- |
| `V7__add_product_minimum_stock.sql` | Thêm INT NOT NULL DEFAULT 0 và CHECK không âm. Giữ V1–V6. |
| `MinimumStockDeserializer.java`, `CreateProductRequest.java`, `UpdateProductRequest.java` | Chỉ đọc token JSON số nguyên. Jackson dùng nhánh absent cho trường bị bỏ và báo lỗi riêng với JSON null. Bean Validation chặn số âm. |
| `Product.java`, `ProductService.java`, `ProductResponse.java` | Map cột mới, tạo mặc định 0 và giữ giá trị cũ khi PUT bỏ trường. So sánh ngưỡng sau khi khóa dòng, giữ timestamp khi no-op và trả giá trị cho ứng dụng. |
| `productApi.ts`, `CreateProductModal.tsx`, `ProductDetailModal.tsx`, `ProductPage.tsx` | Giữ nội dung input ở dạng text cho đến khi kiểm tra xong. Gửi JSON number, hiển thị ngưỡng, đơn vị và giữ luồng phân trang của Task 27. |
| `LoginIntegrationTest.java`, `scripts/qa/` | Kiểm tra MySQL thật, cạnh tranh PUT/PATCH, hai tình huống migration và hồi quy Edge. |

Jackson deserialization khác Bean Validation. Deserializer kiểm tra kiểu trước khi sinh Integer, tránh làm tròn hoặc đổi boolean thành số. Bean Validation áp dụng sau đó. MySQL CHECK bảo vệ khi ghi trực tiếp qua SQL. Trong PUT, transaction và khóa dòng giúp lấy đúng ngưỡng mới nhất cho request bỏ trường. Dirty checking cùng `@DynamicUpdate` ghi các cột thay đổi. PATCH status dùng cùng khóa và không sửa cột ngưỡng.

React kiểm tra chuỗi chữ số và giới hạn trước khi chuyển sang Number. Cách này giữ được dữ liệu dán sai để hiện lỗi thay vì để control tự làm tròn hoặc đưa số về giới hạn. Khi đổi đơn vị, form nhắc kiểm tra lại giá trị. So sánh form sau lỗi mạng PUT cũng bao gồm ngưỡng, còn xác nhận POST vẫn kiểm tra mã chính xác trên server.

### Kiểm thử

```powershell
. 'D:\StockFlowConfig\stockflow-env.ps1'
.\gradlew.bat compileJava test build
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
powershell.exe -NoProfile -File scripts/qa/verify-fresh-product-migration.ps1
$env:STOCKFLOW_QA_MINIMUM_STOCK = '1'
powershell.exe -NoProfile -File scripts/qa/run-category-status-browser.ps1 -ProductList
```

Fresh migration dùng một tiến trình MySQL riêng trên loopback cổng 23328 và account Test tạm. Bài thử nâng cấp tạo đúng một product V6 trên stockflow_mini_test, đối chiếu các cột cũ và lịch sử V1–V6, xác minh ngưỡng 0 rồi dọn fixture. Hai schema của dự án vẫn dùng tài khoản như trước.

| Xác minh | Kết quả thực tế |
| --- | --- |
| Fresh và nâng cấp | MySQL 8.0.45 áp dụng V1–V7 từ schema trống và V7 trên schema V6 có dữ liệu. Cột là INT NOT NULL DEFAULT 0. CHECK được thực thi. Các cột cũ và lịch sử V1–V6 khớp. |
| Backend | 74 test, 0 lỗi, 0 bỏ qua. Có kiểm tra payload sai kiểu, giới hạn, mặc định, bỏ trường, 0, quyền, no-op và PUT đồng thời với PATCH trạng thái. |
| Edge 1366 × 768 | Tạo với ngưỡng hợp lệ, sửa dương về 0 rồi về dương, chặn dữ liệu sai, hiển thị trên danh sách và chi tiết, STAFF chỉ đọc, hủy sửa giữ dữ liệu. |
| REG-T27-01 đến 05 | Đủ 10 sort, size 50, hủy GET sort và size cũ, phục hồi trang sau PUT làm hết dòng. |
| REG-T27-06 và 07 | JWT đã thu hồi trả 401 thật. Fault injection 403 trên GET phân trang giữ phiên và retry chỉ GET. |

Ảnh và console checklist của lượt Edge cuối nằm trong `build/qa/task28-af2e70d88bf7/`. Development áp dụng V7 sau khi bộ kiểm thử và Edge đạt. Kiểm tra các cột cũ khớp và giá trị mới của sản phẩm cũ bằng 0 ngay sau migration.

### Bài tập Postman

1. Dùng ADMIN Test tạo sản phẩm có ngưỡng 20. Kiểm tra GET chi tiết và GET danh sách.
2. Gửi PUT giữ nguyên các trường bắt buộc nhưng bỏ `minimumStock`. Xác nhận 20 được giữ. Gửi lại với 0 và kiểm tra hiển thị chưa thiết lập.
3. Thử `null`, `"20"`, `1.5` và `2147483648`. Kiểm tra 400 và dữ liệu giữ nguyên.
4. Dùng STAFF xem ngưỡng của sản phẩm ACTIVE, rồi thử PUT và đối chiếu lỗi 403.

### Câu hỏi ôn tập

1. Vì sao DTO nhận Integer nullable còn entity dùng int?
2. Bỏ trường minimumStock khác gửi 0 hoặc null như thế nào?
3. Vì sao cần CHECK trong MySQL khi frontend và backend đã validate?
4. Vì sao phải đọc ngưỡng hiện tại sau khi khóa dòng Product?
5. Khi đổi đơn vị từ chai sang thùng, cần kiểm tra gì trước khi lưu cùng ngưỡng?
