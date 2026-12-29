# Sẵn sàng cho Phase 4

Phase 3 cung cấp định danh sản phẩm ổn định, mã duy nhất, quan hệ danh mục có FK RESTRICT, API có phạm vi vai trò và ngưỡng tồn tối thiểu. Có thể tham chiếu dữ liệu này khi xác định nghiệp vụ tiếp theo. Xem [báo cáo audit](phase-3-audit-report.md) và [checklist nghiệm thu](phase-3-acceptance.md).

| Cổng kiểm tra | Điều kiện |
| --- | --- |
| Database | Flyway V1–V7 hợp lệ. Sản phẩm giữ ID và mã. Hành vi ACTIVE/INACTIVE và quan hệ danh mục được kiểm chứng. |
| API | Giữ ProductResponse, quyền STAFF và quy tắc cập nhật. Các nghiệp vụ sau cần hợp đồng riêng đã được duyệt. |
| Security | ADMIN quản lý, STAFF đọc theo phạm vi, kiểm tra trạng thái tài khoản và phiên khi gọi API. |
| Sản phẩm làm dữ liệu tham chiếu | Cần xác nhận cách xử lý lịch sử khi sản phẩm INACTIVE hoặc đổi đơn vị. Cần xác định thời điểm dùng minimumStock và phạm vi đọc nếu phát triển nghiệp vụ kho. |
| Nợ có thể hoãn | Tách bundle frontend, tìm chuỗi con trên dữ liệu lớn, offset sâu, dropdown chưa phân trang và điều kiện khai báo snapshot cho nhiều GET. |
| Điều kiện trước khi tiếp tục | Người dùng nghiệm thu Phase 3 và xác nhận các quy tắc của giai đoạn kế tiếp. |

**CONDITIONAL GO.** Backend, database và Edge regression của Phase 3 đạt trong phạm vi đã chạy. Chưa phát hiện P0/P1. Người dùng còn bước nghiệm thu thủ công trước khi kết luận GO. Tài liệu này ghi điều kiện đầu vào cho quyết định của người dùng.
