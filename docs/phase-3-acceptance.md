# Phase 3 — Checklist nghiệm thu

Người dùng nghiệm thu trực tiếp bằng tài khoản Development hiện có tại `http://127.0.0.1:5173/login`. [Báo cáo audit](phase-3-audit-report.md) lưu kết quả tự động và giới hạn đo. Các ô dưới đây dành cho người nghiệm thu.

| Task | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 20 | Mở Sản phẩm với ADMIN rồi STAFF | ADMIN thấy cả hai trạng thái. STAFF chỉ thấy ACTIVE. Giá, đơn vị và tên danh mục hiển thị theo dữ liệu thật. |
| 21 | ADMIN tạo sản phẩm với mã mới, rồi thử lại mã đó | Tạo được ACTIVE. Mã trùng báo lỗi và chỉ có một bản ghi. Danh mục mới phải ACTIVE. |
| 22 | Mở chi tiết một sản phẩm ACTIVE bằng hai vai trò | Trường và đơn vị khớp danh sách. STAFF nhận 404 khi yêu cầu chi tiết INACTIVE. |
| 23 | ADMIN đổi tên hoặc giá, thử bỏ thay đổi rồi lưu lại | Hủy giữ dữ liệu. Lưu giữ ID, mã và trạng thái. |
| 24 | Ngừng kinh doanh rồi kinh doanh trở lại | STAFF mất quyền xem khi INACTIVE và thấy lại sau khi ACTIVE. ID và mã vẫn giữ nguyên. |
| 25 | Tìm theo một phần mã hoặc tên tiếng Việt | Kết quả thay đổi và bộ đếm tổng giữ phạm vi toàn quyền. Reload giữ từ khóa. |
| 26 | Kết hợp từ khóa và danh mục/trạng thái | Kết quả thỏa đồng thời các điều kiện. STAFF chỉ có bộ lọc danh mục phù hợp. |
| 27 | Chuyển trang, đổi kích thước và sắp xếp | STT liên tục, khoảng kết quả đúng, URL khôi phục được. Trang cuối rỗng phục hồi về trang hợp lệ. |
| 28 | Đặt ngưỡng dương, chỉnh về 0, thử số lẻ và hủy sửa | Ngưỡng dương hiển thị cùng đơn vị. 0 là chưa thiết lập. Số lẻ bị chặn và hủy giữ giá trị đã lưu. |

- [ ] Tôi đã kiểm tra riêng tài khoản ADMIN và STAFF, gồm truy cập đường dẫn theo vai trò.
- [ ] Tôi đã kiểm tra form tạo/sửa, modal chi tiết, xác nhận trạng thái và thao tác bằng bàn phím.
- [ ] Tôi đã kiểm tra bảng, bộ lọc, nút và footer modal ở Edge 1366 × 768.
- [ ] Tôi đã kiểm tra [hợp đồng API](api-specification.md), [quyền](permission-matrix.md) và [ràng buộc dữ liệu](database-design.md).
- [ ] Tôi chấp nhận các giới hạn trong [nợ kỹ thuật](technical-debt.md) và xác nhận nghiệm thu Phase 3.

Khi dùng Postman trên Test, theo dõi HTTP trong tab Network hoặc response của từng request. Dùng token được cấp qua API đăng nhập. So sánh phản hồi ADMIN/STAFF và kiểm tra tổng phân trang cùng điều kiện lọc. Dùng dữ liệu của mình khi kiểm thử Development. Bộ đo và fixture tự động chỉ chạy trên MySQL Test.

**Trạng thái nghiệm thu thủ công** — Chờ người dùng xác nhận.

[Ảnh ADMIN lọc kết hợp](../build/qa/task26-e4e334ba206a/admin-combined-filters.png) · [Ảnh STAFF phân trang](../build/qa/task27-5b0831beac7d/staff-pagination.png) · [Ảnh modal ngưỡng tồn](../build/qa/task28-800318c41d9b/minimum-stock-create.png)
