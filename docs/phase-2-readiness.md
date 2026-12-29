# Điều kiện sẵn sàng Phase 2

Tái sử dụng Spring Security với default deny, DTO validation, giao dịch JPA, IsolatedMySql, axiosClient, AuthProvider, guard, DashboardLayout và theme hiện tại. Kiểm tra [quyết định audit](phase-1-audit-report.md) và [ma trận quyền](permission-matrix.md) trước khi bắt đầu.

Trạng thái audit là **CONDITIONAL GO** cho phát triển local. Còn kiểm tra replay Flyway trên schema trống biệt lập và quét advisory tự động toàn bộ dependency Maven trước nghiệm thu triển khai.

| Hạng mục | Cách áp dụng |
| --- | --- |
| Database | Tạo migration kế tiếp theo thứ tự Flyway và chạy thử trên schema biệt lập. Giữ PK BIGINT, timestamp UTC và naming snake_case. |
| Backend/API | Lát cắt Category bắt đầu bằng schema cần dùng, tiếp đến entity/repository, service, endpoint versioned, rồi UI và kiểm thử. Đọc cần ADMIN/STAFF theo ma trận. Các thao tác quản lý cần ADMIN. Công bố chính sách theo từng method. |
| Validation | Dùng request/response DTO riêng, Bean Validation cho input, constraint cho invariant. Lỗi JSON theo code/message/errors hiện có. |
| Testing | Test bằng MySQL Test với fixture có danh tính và chỉ dọn bản ghi do test tạo. Kiểm tra cả 401, 403 và thay đổi dữ liệu. |
| UI | Dùng layout và token hiện tại. Giữ nhãn dễ hiểu, trạng thái loading, lỗi và danh sách trống. |
| Git | Rà soát tracked và untracked bằng git status, git diff và diff --check trước khi người dùng tự commit. |

Ôn transaction, khóa dòng và index MySQL, validation DTO, Spring Security matcher, React state/effect và request cancellation. Phase 2 bắt đầu sau khi người dùng duyệt báo cáo và phạm vi module đầu tiên.

