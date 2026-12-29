# Phase 3 — Quản lý sản phẩm

Phase 3 nối danh mục, quyền tài khoản và dữ liệu sản phẩm thành một luồng quản lý dùng API thật. ADMIN quản lý thông tin, trạng thái và ngưỡng. STAFF xem danh sách và chi tiết của sản phẩm ACTIVE.

| Task | Kết quả triển khai |
| --- | --- |
| [20](task-20-product-list.md) | Danh sách theo phạm vi vai trò và dữ liệu danh mục. |
| [21](task-21-product-create.md) | Tạo sản phẩm và xác nhận mã sau khi mất phản hồi. |
| [22](task-22-product-detail.md) | Chi tiết theo ID với quyền đọc áp dụng từ truy vấn. |
| [23](task-23-product-update.md) | Sửa thông tin bằng PUT và giữ định danh sản phẩm. |
| [24](task-24-product-status.md) | Chuyển ACTIVE/INACTIVE qua PATCH theo trạng thái đích. |
| [25](task-25-product-search.md) | Tìm chuỗi con theo mã hoặc tên, escape wildcard. |
| [26](task-26-product-filter.md) | Lọc danh mục và trạng thái, dropdown có phạm vi vai trò. |
| [27](task-27-product-pagination.md) | PageResponse, lọc và sort tại MySQL, phục hồi trang rỗng. |
| [28](task-28-product-minimum-stock.md) | Ngưỡng số nguyên, mặc định 0, chỉnh qua POST/PUT. |

```mermaid
erDiagram
    CATEGORY ||--o{ PRODUCT : category_id
    CATEGORY {
        bigint id PK
        string code UK
        string name
        string status
    }
    PRODUCT {
        bigint id PK
        string code UK
        bigint category_id FK
        string name
        string unit
        decimal purchase_price
        decimal selling_price
        string description
        string status
        int minimum_stock
        datetime created_at
        datetime updated_at
    }
```

`products` dùng InnoDB. Mã có tối đa 30 ký tự và giữ duy nhất sau khi sản phẩm INACTIVE. Hai giá dùng DECIMAL(15,2) không âm. Timestamps có độ chính xác microsecond. Khóa ngoại danh mục dùng ON DELETE RESTRICT. Flyway V6 tạo bảng và V7 bổ sung ngưỡng INT mặc định 0. Xem [từ điển dữ liệu](database-design.md) và [quy tắc nghiệp vụ](business-rules.md).

React dùng ProductPage, form chung cho Create/Edit, modal chi tiết và modal xác nhận trạng thái. Axios gắn JWT cho API cùng cấu hình. Spring Security xác thực principal. ProductController nhận yêu cầu và ProductService áp dụng quyền hoặc transaction. ProductRepository đọc với fetch join nhiều-một và count theo đúng phạm vi. Khi ghi, khóa dòng sản phẩm tuần tự hóa PUT/PATCH. UI phân biệt refresh GET với kết quả mutation.

[Hợp đồng API](api-specification.md) · [Phân quyền](permission-matrix.md) · [Kiến trúc](system-architecture.md) · [Nợ kỹ thuật](technical-debt.md) · [Audit](phase-3-audit-report.md) · [Ảnh và checklist nghiệm thu](phase-3-acceptance.md)
