eee# API StockFlow Mini — Phase 1

Base path `/api/v1`. Protected API nhận `Authorization: Bearer <token>`. POST hoặc PUT có body dùng `application/json`. Thành công trả JSON trực tiếp, riêng đăng ký giữ envelope `{ message, data }`. Lỗi trả `code`, `message` và `errors` theo trường khi có validation. Spring Security dùng `UNAUTHENTICATED` cho 401 và `FORBIDDEN` cho 403.

| Method và path | Quyền | Controller → xử lý | Thành công |
| --- | --- | --- | --- |
| GET /health | Public | HealthController | 200, status và application |
| POST /auth/register | Public | AuthController → AuthService | 201, data STAFF PENDING |
| POST /auth/login | Public | LoginController → AuthenticationManager, JwtService | 200, accessToken, tokenType, expiresIn, user |
| GET /auth/me | ACTIVE ADMIN/STAFF | LoginController → principal | 200, id, fullName, email, role |
| POST /auth/logout | ACTIVE ADMIN/STAFF | LoginController → AuthService | 200, message |
| POST /auth/change-password | ACTIVE ADMIN/STAFF | ChangePasswordController → AuthService | 200, message |
| GET /users/me | ACTIVE ADMIN/STAFF | ProfileController → ProfileService | 200, Profile |
| PUT /users/me | ACTIVE ADMIN/STAFF | ProfileController → ProfileService | 200, Profile đã lưu |
| GET /categories | ACTIVE ADMIN/STAFF | CategoryController → CategoryService | 200, CategoryPageResponse |
| GET /categories/statistics | ACTIVE ADMIN/STAFF | CategoryController → CategoryService | 200, thống kê theo quyền |
| POST /categories | ACTIVE ADMIN | CategoryController → CategoryService | 201, CategoryResponse |
| PUT /categories/{id} | ACTIVE ADMIN | CategoryController → CategoryService | 200, CategoryResponse hiện hành |
| PATCH /categories/{id}/status | ACTIVE ADMIN | CategoryController → CategoryService | 200, CategoryResponse hiện hành |
| GET /admin/staff-accounts | ACTIVE ADMIN | StaffAccountController → StaffAccounts | 200, items, total, page, size |
| GET /admin/staff-accounts/{id} | ACTIVE ADMIN | StaffAccountController → StaffAccounts | 200, Account |
| PATCH /admin/staff-accounts/{id}/approve | ACTIVE ADMIN | StaffAccountController → StaffAccounts | 200, Account |
| PATCH /admin/staff-accounts/{id}/reject | ACTIVE ADMIN | StaffAccountController → StaffAccounts | 200, Account |
| PATCH /admin/staff-accounts/{id}/lock | ACTIVE ADMIN | StaffAccountController → StaffAccounts | 200, Account |
| PATCH /admin/staff-accounts/{id}/unlock | ACTIVE ADMIN | StaffAccountController → StaffAccounts | 200, Account |

- **RegisterRequest** nhận fullName, email, password, confirmPassword và agreeTerms. Email chuẩn hóa, mật khẩu mới từ 8 ký tự và tối đa 72 byte UTF-8, đồng ý điều khoản bắt buộc. Trả 400, 409 `DUPLICATE_EMAIL` hoặc 429 khi giới hạn đăng ký.
- **LoginRequest** nhận email và password. Sai thông tin trả 401 `INVALID_CREDENTIALS`. Đúng mật khẩu nhưng tài khoản chưa hoạt động trả 403 với code trạng thái. Giới hạn thử trả 429.
- **Logout** nhận bearer hiện tại, không cần body. Tăng phiên bản token có điều kiện, token cũ trả 401.
- **ChangePassword** nhận currentPassword, newPassword, confirmPassword. Giá trị giữ nguyên như nhập. Sai, trùng, vi phạm policy hoặc xác nhận khác trả 400 có mã cụ thể. Quá giới hạn trả 429. Thành công thu hồi JWT cũ.
- **Profile** trả thông tin nhận diện cùng phone, address, status và timestamps. Ví dụ PUT `{"fullName":"Nguyễn Văn A","phone":null,"address":"Hà Nội"}`. Họ tên 2–100 ký tự, số điện thoại tùy chọn dạng 0 hoặc +84 và 9 chữ số, địa chỉ tối đa 255 ký tự. Contact thiếu, rỗng hoặc null được xóa. Payload có trường ngoài contract trả 400.
- **StaffAccounts** nhận search, status, page mặc định 0, size mặc định 10 và tối đa 100. Tìm substring theo tên/email. Reject yêu cầu reason tối đa 500 ký tự. ID ngoài phạm vi STAFF trả 404, transition không hợp lệ trả 409. Approval metadata lấy từ principal.
- Lỗi hệ thống trả 500 với thông báo chung. UTC timestamp sử dụng datetime theo convention hiện tại.

**GET /categories** sử dụng response phân trang thay cho mảng `Category[]` kể từ Task 19. `content` chứa các CategoryResponse với id, code, name, description nullable, status, createdAt và updatedAt. Metadata gồm `page`, `size`, `totalElements`, `totalPages`, `first`, `last`. Thứ tự cố định là createdAt DESC rồi id DESC. Truy vấn trang vượt phạm vi trả 200 với `content: []` cùng metadata của bộ lọc.

| Query parameter | Hợp đồng |
| --- | --- |
| `keyword` | Không bắt buộc. Trim hai đầu, tối đa 100 điểm mã Unicode. Tìm chuỗi con trong mã hoặc tên theo collation MySQL. |
| `status` | Bỏ tham số để ADMIN xem tất cả. Giá trị hợp lệ là `ACTIVE` hoặc `INACTIVE`. STAFF mặc định ACTIVE và yêu cầu INACTIVE nhận 403. |
| `page` | Số nguyên từ 0, mặc định 0. Tích `page × size` tối đa 2.147.483.647. |
| `size` | Số nguyên từ 1 đến 100, mặc định 10. |

Query sai trả 400 `INVALID_PARAMETER`. Phiên vô hiệu trả 401. STAFF yêu cầu INACTIVE trả 403 `FORBIDDEN`. Lỗi hệ thống trả 500 `SERVER_ERROR`.

**GET /categories/statistics** trả `{"total":25,"active":20,"inactive":5}` cho ADMIN và `{"total":20,"active":20}` cho STAFF. Số liệu độc lập với bộ lọc. Hai endpoint có thể phản ánh các thời điểm khác nhau nếu có thao tác ghi xen giữa.

**PATCH /categories/{id}/status** nhận ID nguyên dương và JSON chỉ có `{"status":"INACTIVE"}` hoặc `{"status":"ACTIVE"}`. Trả toàn bộ CategoryResponse. Gửi lại cùng trạng thái giữ nguyên `updatedAt`. Trả 400 nếu JSON, trạng thái hoặc ID sai, 401 nếu phiên hết hiệu lực hoặc thiếu xác thực, 403 nếu STAFF gọi, 404 với `CATEGORY_NOT_FOUND` nếu ID hợp lệ nhưng không tồn tại, và 500 khi lỗi hệ thống.

**POST /categories** nhận `{"code":"DM001","name":"Đồ uống","description":"Nhóm đồ uống"}`. Chỉ ba trường này được chấp nhận. Trim hai đầu, mã ASCII được viết hoa và giới hạn 30 ký tự, tên tối đa 100 điểm mã Unicode, mô tả tối đa 500. Mô tả thiếu hoặc trắng lưu NULL. Response 201 chứa bản ghi ACTIVE do server tạo. Dữ liệu sai nhận 400, phiên không hợp lệ nhận 401, STAFF nhận 403. Trùng mã hoặc tên nhận 409 với `CATEGORY_CODE_ALREADY_EXISTS` hoặc `CATEGORY_NAME_ALREADY_EXISTS` và lỗi ở field tương ứng, kể cả khi bản ghi cũ INACTIVE. Lỗi ghi khác trả HTTP 500 an toàn. Các method ghi còn lại tuân thủ từ chối mặc định.

**PUT /categories/{id}** nhận `{"name":"Nước giải khát","description":null}`. ID phải là số nguyên dương. Tên bắt buộc tối đa 100 điểm mã Unicode, mô tả tối đa 500. Cả hai được trim. Mô tả thiếu, null hoặc trắng lưu NULL. Chỉ hai trường này được chấp nhận. ID, mã, trạng thái và ngày tạo giữ nguyên. Không đổi dữ liệu sau chuẩn hóa vẫn trả 200 và giữ updatedAt. Lỗi 400 khi ID hoặc body sai, 401 khi phiên vô hiệu, 403 khi STAFF gọi, 404 `CATEGORY_NOT_FOUND`, 409 `CATEGORY_NAME_ALREADY_EXISTS` theo field name và 500 an toàn khi lỗi hệ thống.

Bằng chứng: RegistrationIntegrationTest, LoginIntegrationTest, ChangePasswordIntegrationTest, StockFlowApplicationTests và Edge full journey.

