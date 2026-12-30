# Phase 4 — Quản lý nhà cung cấp

Phase 4 đưa danh sách, tạo, chi tiết, chỉnh sửa, ngừng/kích hoạt lại và tìm kiếm/phân trang vào hai dashboard StockFlow Mini. Quy tắc chuẩn nằm trong [Business Rules](business-rules.md), [API Specification](api-specification.md) và [Permission Matrix](permission-matrix.md).

## Database và luồng dữ liệu

```mermaid
erDiagram
    SUPPLIERS {
        bigint id PK
        varchar code UK
        varchar name
        varchar status
        datetime created_at
        datetime updated_at
    }
```

V8 tạo bảng độc lập. Các trường tùy chọn gồm người liên hệ, điện thoại, email, địa chỉ, mã số thuế và mô tả. Điện thoại và mã số thuế dùng chuỗi để giữ số 0 đầu. UNIQUE bảo vệ mã trên mọi trạng thái, còn CHECK giữ trạng thái hợp lệ. Hai index phục vụ thứ tự ngày tạo và ID, có hoặc không có phạm vi trạng thái.

`SupplierPage` truyền việc đồng bộ URL, debounce, phân trang và tải thống kê cho `useSupplierList`. Modal dùng form controlled, lấy chi tiết từ API và gửi payload chỉ gồm những trường được phép. Axios gắn JWT vào API StockFlow. Controller nhận DTO và principal, service áp dụng quyền và transaction, repository đưa predicate và Pageable xuống MySQL. Response DTO đi ngược về table. `COUNT` cho biết tổng kết quả trong bộ lọc, còn endpoint statistics đếm theo vai trò.

`SupplierService.update` và `updateStatus` khóa cùng một dòng. Hibernate dirty checking ghi các thay đổi khi flush transaction. `Supplier.updateDetails` và `changeStatus` thoát sớm ở trường hợp no-op để giữ timestamp. Rollback sau flush vẫn hoàn tác transaction. Các ghi hợp lệ cùng trường tuân theo lần ghi cuối.

## Kiến thức ôn tập

1. Vì sao kiểm tra mã tồn tại trong service vẫn cần UNIQUE ở MySQL?
2. Index kết hợp `status, created_at, id` phục vụ truy vấn nào?
3. Collation ảnh hưởng cách tìm tiếng Việt thế nào?
4. CHECK và Bean Validation chịu trách nhiệm ở đâu?
5. Vì sao PUT và PATCH khóa cùng một dòng?
6. Dirty checking phát hiện thay đổi thế nào?
7. Vì sao cần cả `LIMIT/OFFSET` và `COUNT`?
8. `useState`, `useEffect`, `useRef` và `useSearchParams` có vai trò gì trong danh sách?
9. Vì sao phải gắn việc xử lý phản hồi với đúng truy vấn và phiên?
10. Integration test, regression test và fault injection trả lời những câu hỏi khác nhau nào?

<details>
<summary>Đáp án</summary>

1. Hai request có thể cùng thấy mã còn trống trước khi ghi. UNIQUE quyết định ở điểm ghi và chỉ cho một dòng tồn tại.
2. Phạm vi có trạng thái cố định, sắp theo ngày tạo và ID. Dùng EXPLAIN để xem MySQL chọn kế hoạch thật.
3. `utf8mb4_unicode_ci` dùng quy tắc so sánh Unicode và có thể coi chữ hoa/thường, có/không dấu là tương đương. Test chỉ khẳng định các ví dụ được chạy.
4. CHECK bảo vệ mọi đường ghi vào database. Bean Validation kiểm tra request trước khi service xử lý và giúp trả lỗi có cấu trúc.
5. Hai thao tác phải đọc trạng thái đã commit mới nhất của cùng bản ghi rồi tuần tự ghi. Khóa kết thúc cùng transaction.
6. Hibernate đối chiếu entity được quản lý với trạng thái đã tải. Khi trường đổi, flush phát sinh SQL; no-op giữ nguyên giá trị.
7. LIMIT/OFFSET chọn dòng của một trang. COUNT cho biết người dùng còn bao nhiêu kết quả và trang.
8. State giữ input và kết quả. Effect đồng bộ URL/network và hủy timer. Ref giữ ID request và lần phục hồi qua render. SearchParams giữ truy vấn có thể reload và Back/Forward.
9. AbortController hủy việc chờ request đã lỗi thời. So token và ID request trước khi cập nhật state bảo vệ giao diện khỏi kết quả của phiên hay truy vấn cũ.
10. Integration test kiểm tra nhiều lớp với MySQL thật. Regression kiểm tra hành vi đã có. Fault injection tạo thời điểm lỗi có kiểm soát để kiểm tra phản hồi chậm, đến trễ hoặc thất lạc.

</details>

Các giới hạn và kết quả chạy thực tế nằm trong [Final Audit](phase-4-audit-report.md).
