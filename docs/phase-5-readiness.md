# Điều kiện chuyển sang Phase 5

**CONDITIONAL GO.** Các kiểm tra đã chạy cho thấy nền tảng Phase 4 hoạt động. Nghiệm thu thủ công chưa được xác nhận và căn nguyên hai timeout lịch sử chưa được xác định. Cần chốt những mục còn mở trong checklist trước khi chuyển phase.

Phase 4 cung cấp bảng `suppliers` độc lập ở V8, API phân trang và thống kê, quản lý nhà cung cấp theo vai trò, JWT session guard, error handling chung và kiểm thử MySQL Test. Controller, form và cơ chế tải lại có thể được tái sử dụng khi yêu cầu của phase tiếp theo được xác nhận.

ADMIN quản lý và xem toàn bộ nhà cung cấp. STAFF chỉ đọc ACTIVE. Mã đã cấp tiếp tục được giữ khi ngừng sử dụng. Xem [API](api-specification.md) và [Business Rules](business-rules.md).

## Điều kiện nghiệm thu

- Xem các kết quả PASS, FAIL và NOT VERIFIED trong [checklist Phase 4](phase-4-acceptance.md).
- Xem số lượt của điều tra PUT, giới hạn và quyết định hiện tại trong [báo cáo audit](phase-4-audit-report.md).
- Chủ dự án xác nhận nghiệm thu trên Development trước khi chuyển phase.
- Phạm vi nghiệp vụ, quan hệ dữ liệu với các module tương lai và dependency bổ sung sẽ được xác nhận theo đặc tả Phase 5.
