# Checklist nghiệm thu Phase 4

| Task | Yêu cầu | Kỳ vọng | Thực tế | Trạng thái | File hoặc test |
| --- | --- | --- | --- | --- | --- |
| 29 | Danh sách và phạm vi | ADMIN hai trạng thái, STAFF chỉ ACTIVE, thứ tự ổn định | Kiểm tra API trên MySQL Test qua | PASS | `supplierListUsesRoleAndStableOrderWithoutChangingRows`, `SupplierRepository.search` |
| 30 | Thêm và chuẩn hóa | Một mã duy nhất, mặc định ACTIVE, từ chối ghi không hợp lệ | Kiểm tra lifecycle, validation và POST đồng thời cùng mã qua | PASS | `supplierCreationNormalizesDataAndKeepsDatabaseScope`, `concurrentSupplierCreationStoresOneRowPerUniqueCode` |
| 31 | Chi tiết | STAFF nhận 404 với INACTIVE hoặc ID không tồn tại, GET chỉ đọc | Integration test kiểm tra cả hai vai trò và dữ liệu trước/sau | PASS | `supplierDetailUsesDatabaseVisibilityAndKeepsRowsUnchanged` |
| 32 | Sửa thông tin | Bảo vệ mã, ID và trạng thái, PUT đồng thời khóa cùng dòng, no-op giữ timestamp | Integration test qua, kết quả render sau PUT ghi riêng trong báo cáo | PASS | `supplierUpdatePreservesIdentityAndStatusAndSkipsNoOp`, `supplierUpdateWaitsForRowLockAndSerializesIdenticalRequests` |
| 33 | Ngừng và kích hoạt | PATCH chỉ nhận trạng thái hợp lệ, giữ dữ liệu, dùng cùng khóa với PUT | Lifecycle, quyền, dữ liệu, concurrency và rollback sau flush qua | PASS | `supplierStatusLifecyclePreservesDataAndRoleVisibility`, `supplierStatusRequiresAdminAndStrictTarget`, `SupplierStatusRollbackIntegrationTest` |
| 34 | Tìm kiếm và phân trang | Bốn trường tìm kiếm, scope SQL, metadata chính xác, statistics độc lập | Integration test qua, gồm wildcard theo nghĩa đen và kiểm tra bản ghi sau GET | PASS | `supplierSearchPaginationAndStatisticsRespectRoleAndKeepDataUnchanged`, `supplierQueryRejectsAmbiguousParametersAndStatisticsRequiresAuthentication` |
| 29–34 | Phân quyền và CORS | JWT, scope vai trò, không nhận quyền từ payload, origin được cấu hình | Source và bộ test luồng API/CORS chạy qua, không có endpoint DELETE trong controller | PASS | `SecurityConfig`, `ApiCorsConfig`, `DashboardGuard`, `LoginIntegrationTest` |
| 32–34 | Làm mới trang sau mutation | PUT giữ trang 2 hợp lệ, PATCH phục hồi khi mất trang, stats cập nhật | Edge qua 14 lượt PUT, gồm 4 ca điều phối mạng, và ca PATCH phục hồi bộ lọc | PASS | `put-stability.json`, ảnh trang 2 sau PUT, ảnh phục hồi trang |
| 29–34 | Ma trận lỗi trình duyệt đầy đủ | Thử từng lỗi mạng, xác thực, form và điều hướng với mỗi phương thức | Chạy các kịch bản được liệt kê trong báo cáo audit. Các tổ hợp riêng ngoài danh sách chưa được xác minh | NOT VERIFIED | [Báo cáo audit](phase-4-audit-report.md) |
| 29–34 | Nghiệm thu thủ công | Chủ dự án xác nhận luồng theo cả ADMIN và STAFF | Chờ xác nhận trên Development | NOT VERIFIED | `/admin/suppliers`, `/staff/suppliers` |

Số lượt PUT, giới hạn và phạm vi của từng bằng chứng nằm trong [báo cáo audit](phase-4-audit-report.md).
