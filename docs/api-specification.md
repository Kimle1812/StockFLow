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
| GET /products | ACTIVE ADMIN/STAFF | ProductController → ProductService | 200, trang ProductResponse theo phạm vi vai trò |
| GET /products/code-exists | ACTIVE ADMIN | ProductController → ProductService | 200, boolean kiểm tra chính xác mã khi cần xác nhận POST |
| POST /products | ACTIVE ADMIN | ProductController → ProductService | 201, ProductResponse |
| GET /products/{id} | ACTIVE ADMIN/STAFF | ProductController → ProductService | 200, ProductResponse. STAFF chỉ nhận ACTIVE. |
| PUT /products/{id} | ACTIVE ADMIN | ProductController → ProductService | 200, ProductResponse |
| PATCH /products/{id}/status | ACTIVE ADMIN | ProductController → ProductService | 200, ProductResponse |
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

**GET /products** trả các mục có id, code, name, categoryId, categoryName, unit, purchasePrice, sellingPrice, description nullable, status, createdAt và updatedAt trong `content`. Giá là số JSON lấy từ DECIMAL. Thứ tự mặc định là createdAt DESC rồi id DESC. Sản phẩm ACTIVE thuộc danh mục INACTIVE vẫn có thể xuất hiện. Trả 200 với `content: []` khi rỗng, 401 với phiên vô hiệu, 403 với yêu cầu ngoài quyền, 500 với lỗi hệ thống chung.

**POST /products** nhận code, name, categoryId, unit, purchasePrice, sellingPrice và description tùy chọn. Giá nhận số JSON dạng thập phân hoặc chuỗi thập phân như `"12.34"` để InputNumber stringMode truyền nguyên giá trị. ID, status, timestamps và trường lạ bị từ chối. Trả 201 với ProductResponse trạng thái ACTIVE. Trả 400 nếu dữ liệu sai, 401 nếu phiên vô hiệu, 403 nếu STAFF gọi, 404 `CATEGORY_NOT_FOUND`, 409 `CATEGORY_INACTIVE` hoặc `PRODUCT_CODE_ALREADY_EXISTS` và 500 chung. Lỗi theo cấu trúc code/message/errors.

**GET /products/{id}** dùng ID nguyên dương trong phạm vi Long và trả một ProductResponse. Trả 400 nếu ID sai, 401 nếu phiên vô hiệu, 403 nếu không có quyền sử dụng API và 404 với `PRODUCT_NOT_FOUND` nếu sản phẩm không tồn tại trong phạm vi vai trò. Cả hai trường hợp ID thiếu và STAFF đọc INACTIVE có cùng body lỗi. Danh mục chỉ xuất hiện dưới dạng ID và tên.

ADMIN có thể yêu cầu `GET /products/{id}?includeCategoryStatus=true` để nạp trạng thái danh mục hiện tại vào form sửa. Trường `categoryStatus` chỉ có khi ADMIN yêu cầu. GET mặc định giữ nguyên hợp đồng.

**PUT /products/{id}** nhận `name`, `categoryId`, `unit`, `purchasePrice`, `sellingPrice` và `description` tùy chọn. Quy tắc kiểu và độ chính xác giá giống POST. Trả 200 cả khi không đổi dữ liệu. Giá tương đương về số giữ nguyên `updatedAt`. Danh mục hiện tại có thể được giữ dù INACTIVE. Chuyển sang danh mục khác yêu cầu đích ACTIVE. Trả 400 với ID/payload sai, 401 với phiên vô hiệu, 403 nếu STAFF gọi, 404 `PRODUCT_NOT_FOUND` hoặc `CATEGORY_NOT_FOUND`, 409 `CATEGORY_INACTIVE` và 500 chung khi lỗi hệ thống.

**PATCH /products/{id}/status** chỉ nhận `{"status":"ACTIVE"}` hoặc `{"status":"INACTIVE"}` và trả 200 cùng ProductResponse. Gửi lại trạng thái hiện tại giữ `updatedAt`. Trả 400 với ID hoặc payload sai, 401 với phiên vô hiệu, 403 nếu STAFF gọi, 404 `PRODUCT_NOT_FOUND` và 500 `SERVER_ERROR` khi lỗi hệ thống.

**PATCH /categories/{id}/status** nhận ID nguyên dương và JSON chỉ có `{"status":"INACTIVE"}` hoặc `{"status":"ACTIVE"}`. Trả toàn bộ CategoryResponse. Gửi lại cùng trạng thái giữ nguyên `updatedAt`. Trả 400 nếu JSON, trạng thái hoặc ID sai, 401 nếu phiên hết hiệu lực hoặc thiếu xác thực, 403 nếu STAFF gọi, 404 với `CATEGORY_NOT_FOUND` nếu ID hợp lệ nhưng không tồn tại, và 500 khi lỗi hệ thống.

**POST /categories** nhận `{"code":"DM001","name":"Đồ uống","description":"Nhóm đồ uống"}`. Chỉ ba trường này được chấp nhận. Trim hai đầu, mã ASCII được viết hoa và giới hạn 30 ký tự, tên tối đa 100 điểm mã Unicode, mô tả tối đa 500. Mô tả thiếu hoặc trắng lưu NULL. Response 201 chứa bản ghi ACTIVE do server tạo. Dữ liệu sai nhận 400, phiên không hợp lệ nhận 401, STAFF nhận 403. Trùng mã hoặc tên nhận 409 với `CATEGORY_CODE_ALREADY_EXISTS` hoặc `CATEGORY_NAME_ALREADY_EXISTS` và lỗi ở field tương ứng, kể cả khi bản ghi cũ INACTIVE. Lỗi ghi khác trả HTTP 500 an toàn. Các method ghi còn lại tuân thủ từ chối mặc định.

**PUT /categories/{id}** nhận `{"name":"Nước giải khát","description":null}`. ID phải là số nguyên dương. Tên bắt buộc tối đa 100 điểm mã Unicode, mô tả tối đa 500. Cả hai được trim. Mô tả thiếu, null hoặc trắng lưu NULL. Chỉ hai trường này được chấp nhận. ID, mã, trạng thái và ngày tạo giữ nguyên. Không đổi dữ liệu sau chuẩn hóa vẫn trả 200 và giữ updatedAt. Lỗi 400 khi ID hoặc body sai, 401 khi phiên vô hiệu, 403 khi STAFF gọi, 404 `CATEGORY_NOT_FOUND`, 409 `CATEGORY_NAME_ALREADY_EXISTS` theo field name và 500 an toàn khi lỗi hệ thống.

Bằng chứng: RegistrationIntegrationTest, LoginIntegrationTest, ChangePasswordIntegrationTest, StockFlowApplicationTests và Edge full journey.

## Danh sách nhà cung cấp

`GET /api/v1/suppliers` yêu cầu Bearer JWT và trả response phân trang với `content` và metadata. ADMIN xem cả hai trạng thái. STAFF chỉ xem ACTIVE và nhận 403 nếu yêu cầu INACTIVE. Thống kê độc lập qua `GET /api/v1/suppliers/statistics`. Xem [hợp đồng Task 34](task-34-supplier-search-pagination.md).

`POST /api/v1/suppliers` dành cho ADMIN và trả `201 SupplierResponse`. Trùng mã trả `409 SUPPLIER_CODE_ALREADY_EXISTS`. Xem [Task 30](task-30-create-supplier.md) để biết trường nhập và validation.

`GET /api/v1/suppliers/{id}` trả `200 SupplierResponse` nếu bản ghi thuộc phạm vi role. ID sai trả 400. Bản ghi bị ẩn hoặc không tồn tại cùng trả `404 SUPPLIER_NOT_FOUND`. Xem [Task 31](task-31-supplier-detail.md).

`PUT /api/v1/suppliers/{id}` chỉ dành cho ADMIN. Cập nhật toàn bộ nhóm trường editable và trả `200 SupplierResponse`. Optional bỏ qua thành null. Xem [Task 32](task-32-update-supplier.md).

`PATCH /api/v1/suppliers/{id}/status` chỉ dành cho ADMIN. Nhận `{"status":"ACTIVE"}` hoặc `{"status":"INACTIVE"}`, trả 200 cùng SupplierResponse. Xem [Task 33](task-33-supplier-status.md).

### Danh sách nhân viên

- `GET /api/v1/admin/staff-accounts` chỉ dành cho ADMIN. Giữ các tham số `search`, `status`, `page`, `size` và response `items`, `total`, `page`, `size`. ID giảm dần, page mặc định 0, size mặc định 10. Mỗi item bổ sung `phone`, `address` và `updatedAt`. Trường approval hiện có vẫn được trả về.
- `GET /api/v1/admin/staff-accounts/statistics` chỉ dành cho ADMIN và trả `total`, `active`, `pending`, `locked`, `rejected`. Đếm toàn bộ STAFF, độc lập với bộ lọc. Thiếu JWT hợp lệ trả 401, STAFF với JWT hợp lệ nhận 403.

Xem [Task 35](task-35-employee-list.md).

`POST /api/v1/admin/staff-accounts` dành cho ADMIN và trả 201 với DTO tài khoản STAFF ACTIVE. Nhận `fullName`, `email`, `phone`, `address`, `password`, `confirmPassword`. Trường hệ thống bị từ chối. Email đã dùng trả 409 `DUPLICATE_EMAIL`. Xem [Task 36](task-36-employee-create.md).

`GET /api/v1/admin/staff-accounts/{id}` đọc hồ sơ STAFF hiện tại. `PUT /api/v1/admin/staff-accounts/{id}` cập nhật `fullName`, `phone`, `address`. Cả hai yêu cầu ADMIN và Long dương. PUT yêu cầu họ tên. Phone và address thiếu, null hoặc rỗng sẽ được xóa. ID ADMIN và ID chưa tồn tại trả 404 `STAFF_NOT_FOUND`. Xem [Task 37](task-37-employee-update.md).

`PATCH /api/v1/admin/staff-accounts/{id}/lock` chuyển ACTIVE sang LOCKED và thu hồi JWT. `PATCH /api/v1/admin/staff-accounts/{id}/unlock` chuyển LOCKED sang ACTIVE. Hai endpoint yêu cầu ADMIN, Long dương và request không body. Gọi lại trên trạng thái đích trả 409. Xem [Task 38](task-38-employee-lock-unlock.md).

Danh sách hỗ trợ `keyword` (tên, email, điện thoại), giữ alias `search`, lọc trạng thái và phân trang. Giữ `items` và `total`, bổ sung `totalPages`, `first`, `last`. Xem [Task 39](task-39-employee-search-filter.md).

## Tìm kiếm và thống kê sản phẩm

`GET /api/v1/products?keyword=Nước` lọc theo mã hoặc tên và theo vai trò của phiên JWT. Không khớp trả 200 với `content: []`. Keyword dài hơn 100 điểm mã Unicode sau trim trả 400 `INVALID_PARAMETER` với `errors.keyword`.

`GET /api/v1/products/statistics` trả `total`, `active` và `inactive` cho ADMIN. STAFF nhận `total` và `active`, đều là số ACTIVE. Cả hai GET yêu cầu phiên hợp lệ và dùng cùng chính sách CORS với danh sách sản phẩm.

### Lọc sản phẩm theo danh mục và trạng thái

`GET /api/v1/products?keyword=nước&categoryId=1&status=ACTIVE` kết hợp ba điều kiện. `categoryId` là số nguyên dương trong phạm vi Long và `status` chỉ nhận ACTIVE hoặc INACTIVE. Tất cả danh mục hoặc trạng thái tương ứng với việc bỏ tham số. ID hợp lệ nhưng không có kết quả trả 200 với `content: []`. Giá trị tường minh sai trả 400 `INVALID_PARAMETER`. STAFF gửi INACTIVE nhận 403 `FORBIDDEN` và vẫn giữ phiên đăng nhập.

`GET /api/v1/products/filter-options/categories` trả mảng theo tên và ID. ADMIN nhận `id`, `name`, `status` của mọi danh mục. STAFF nhận `id`, `name` của danh mục ACTIVE hoặc danh mục còn sản phẩm ACTIVE. API options và statistics độc lập với ba tham số lọc của danh sách.

### Phân trang và sắp xếp sản phẩm

`GET /api/v1/products?page=1&size=10&sort=name,asc` trả `content`, `page`, `size`, `totalElements`, `totalPages`, `first` và `last`. Mặc định page 0, size 10, sort `createdAt,desc`. Size hợp lệ từ 1 đến 100. Sort nhận đúng một cặp field, direction. Field hợp lệ gồm `createdAt`, `code`, `name`, `purchasePrice`, `sellingPrice`. Direction là `asc` hoặc `desc`. Mọi sort thêm ID giảm dần để phá thế bằng. Tham số sai trả 400 với trường tương ứng trong `errors`.

Page vượt phạm vi trả 200 và giữ số trang đã yêu cầu, `content: []` cùng tổng đã lọc. Với tập rỗng, `totalElements` và `totalPages` bằng 0. `first` đúng khi page 0. `last` đúng khi không có trang kế tiếp, gồm cả tập rỗng và page vượt phạm vi.

`GET /api/v1/products/code-exists?code=SP001` chỉ dành cho ADMIN, đối chiếu chính xác mã theo unique index. Trả boolean để modal xác nhận sau khi mất phản hồi POST. Mã sai định dạng hoặc bỏ trống trả 400.

### Ngưỡng tồn kho tối thiểu

ProductResponse thêm `minimumStock` dạng số nguyên cho GET danh sách, GET chi tiết, POST, PUT và PATCH trạng thái. POST và PUT nhận trường JSON `minimumStock` tùy chọn, trong khoảng 0–2147483647. Bỏ trường khi POST dùng 0. Bỏ trường khi PUT giữ giá trị hiện tại. Gửi 0 để xóa ngưỡng. Gửi null, chuỗi, boolean, object, array hoặc số thập phân trả 400 `VALIDATION_ERROR`. STAFF đọc trường này với cùng phạm vi ACTIVE hiện có. PATCH trạng thái chỉ nhận `status`.
