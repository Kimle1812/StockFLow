# Task 17 — Chỉnh sửa danh mục

## Phạm vi

Tái sử dụng bảng categories từ Flyway V5 và giữ các endpoint đọc, tạo hiện có. Backend chỉ cấp PUT /api/v1/categories/{id} cho ADMIN ACTIVE có JWT hợp lệ. PUT thay thế tên và mô tả. Mô tả thiếu hoặc trắng được lưu NULL. ID, mã, trạng thái và ngày tạo giữ nguyên. ADMIN có thể sửa danh mục INACTIVE mà không kích hoạt lại.

[Quy tắc nghiệp vụ](business-rules.md) · [Ma trận quyền](permission-matrix.md) · [Hợp đồng API](api-specification.md) · [Database](database-design.md)

## Luồng xử lý

```mermaid
flowchart LR
    E[Nút Chỉnh sửa] --> M[Modal và Ant Design Form]
    M --> A[categoryApi và Axios]
    A --> S[Spring Security]
    S --> C[CategoryController]
    C --> V[CategoryService]
    V --> R[CategoryRepository]
    R --> D[MySQL]
    V --> O[CategoryResponse]
    O --> G[GET tải lại danh sách]
```

- GET đọc, POST tạo, PUT thay thế tập trường được chỉnh sửa. PATCH thường mang thay đổi một phần. `@PathVariable` đọc ID ổn định từ URL, tên có thể đổi và không dùng để quyết định dòng nào được cập nhật.
- UpdateCategoryRequest chỉ khai báo tên và mô tả. DTO chuẩn hóa trước validation, từ chối trường lạ và dùng cùng quy ước Unicode với POST. CategoryText tái sử dụng logic trim và chuyển mô tả trắng thành NULL.
- Spring Data suy ra truy vấn `existsByNameAndIdNot` để so sánh tên theo collation hiện hành và bỏ chính ID đang sửa. Unique index bắt race giữa hai ID.
- Entity đã được đọc qua repository là managed trong transaction. Hibernate phát hiện thay đổi bằng dirty checking. `flush()` gửi UPDATE để bắt lỗi unique ở service, còn transaction quyết định commit hoặc rollback. Entity detached không tự đồng bộ thay đổi với database. Lưu không đổi trả DTO hiện hành trước khi sửa entity, nên updatedAt giữ nguyên.
- Khóa dòng `PESSIMISTIC_WRITE` tuần tự hóa ghi cùng ID. Chính sách **last-write-wins** áp dụng cho tên và mô tả. Form cũ có thể ghi sau và thay giá trị mới hơn. Không cần thêm cột phiên bản cho phạm vi MVP này.
- CategoryPage mở cùng modal tạo ở chế độ sửa, lấy prefill từ bản ghi đã tải. Một instance form mới cho mỗi ID dùng initialValues. Với form được giữ giữa các ID, Ant Design có thể dùng setFieldsValue để điền lại, kèm dọn validation cũ. Mã và trạng thái chỉ đọc. useRef chặn gửi lặp. Token, trạng thái mounted và thế hệ GET bảo vệ response muộn. Sau 200, UI chỉ tải lại GET, kể cả lần GET đầu tiên bị lỗi.

## Bài tập Postman

Trên MySQL Test, đăng nhập ADMIN và tạo hai danh mục. Gọi GET để lấy ID. PUT vào danh mục thứ nhất để sửa tên/mô tả, rồi GET đối chiếu ID, mã và timestamp. Thử tên danh mục thứ hai để nhận 409; thêm code vào body để nhận 400. Dùng JWT STAFF kiểm tra PUT trả 403 và GET vẫn trả 200. Dọn fixture sau khi thử.

## Thành phần tái sử dụng

Task 18 và 19 có thể mở rộng Category entity, repository, service/controller, CategoryResponse, Axios API layer và CategoryPage. V5, quyền riêng theo HTTP method và quy tắc thứ tự createdAt/id tiếp tục là nền tảng. Các thao tác xóa, đổi trạng thái, tìm kiếm và phân trang nằm ngoài Task 17.

## Kiểm thử thực tế

| Nhóm | Kết quả | Bằng chứng |
| --- | --- | --- |
| CAT-UPDATE-01–28, 31–33 | PASS | LoginIntegrationTest trên MySQL Test kiểm tra 200, 400, 401, 403, 404 và 409; biên Unicode 100/500, dữ liệu hệ thống, INACTIVE, no-op và thứ tự. |
| CAT-UPDATE-29–30, 34 | PASS | Hai ID cạnh tranh tên cho 200/409. Hai cập nhật cùng ID đều 200 và ghi theo last-write-wins. Edge QA giữ khóa MySQL để làm PUT thất bại với 500 và xác nhận dữ liệu cũ. |
| CAT-UPDATE-35 | PASS | 47/47 test Gradle, backend compile/build và frontend build/lint thành công. |
| FE-UPDATE-01–16, 19–20, 24–26 | PASS | Edge 1366 × 768 kiểm tra prefill khác ID, field chỉ đọc, validation, Hủy, chặn bấm lặp, 404/409, refresh, reload, STAFF, sorting và Create Modal. |
| FE-UPDATE-17–18, 21–23 | PASS | Edge giữ/ngắt response thật để kiểm tra lỗi mạng, phiên hết hạn, PUT cũ trả sau logout, GET cũ bị loại khi tải lại, và GET lỗi sau PUT 200. |

Ảnh kiểm thử trong thư mục TEMP `stockflow-task17-4f839ca58d9f41c2a601165c049fec7f` gồm `edit-modal.png`, `edit-success.png` và `edit-staff.png`. Fixture và tiến trình Edge QA đã được dọn. Vite vẫn có cảnh báo kích thước bundle. Development chỉ được truy vấn đọc.
