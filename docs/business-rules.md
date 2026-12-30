# StockFlow Mini — Quy tắc tài khoản và đăng nhập

Chính sách đăng ký công khai để tạo ADMIN bằng mã thiết lập đã được thay thế bởi các quy tắc dưới đây.

| ID | Quy tắc |
| --- | --- |
| BR-ACCOUNT-01 | Mỗi schema tối đa một ADMIN. Không có thao tác xóa, khóa hoặc đổi role ADMIN qua API quản lý STAFF. |
| BR-ACCOUNT-02 | ADMIN là chủ cửa hàng, chỉ được khởi tạo bằng chế độ CLI nội bộ. Quyền bootstrap được tiêu thụ cùng transaction với việc tạo ADMIN. |
| BR-ACCOUNT-03 | Đăng ký công khai chỉ tạo STAFF và backend tự gán role. |
| BR-ACCOUNT-04 | STAFF mới có trạng thái PENDING. Đăng ký không cấp JWT và không tạo phiên. |
| BR-ACCOUNT-05 | ADMIN phê duyệt PENDING thành ACTIVE và hệ thống lưu người duyệt, thời điểm. |
| BR-ACCOUNT-06 | ADMIN từ chối PENDING thành REJECTED kèm lý do và thời điểm. Email vẫn thuộc tài khoản cũ. |
| BR-ACCOUNT-07 | ADMIN khóa ACTIVE thành LOCKED. Tăng phiên bản token để thu hồi các token đã cấp. |
| BR-ACCOUNT-08 | ADMIN mở khóa LOCKED thành ACTIVE. Nhân viên đăng nhập lại để nhận token phiên bản mới. |
| BR-ACCOUNT-09 | Chỉ ACTIVE được cấp JWT. Trạng thái tài khoản chỉ được tiết lộ sau khi xác minh mật khẩu. |
| BR-ACCOUNT-10 | API quản lý STAFF yêu cầu role ADMIN do backend xác minh. |
| BR-ACCOUNT-11 | Email được trim, chuyển chữ thường và duy nhất. Mật khẩu được băm BCrypt. |
| BR-ACCOUNT-12 | Chỉ bốn chuyển tiếp đã mô tả được hỗ trợ, mỗi chuyển tiếp thực hiện dưới khóa bản ghi trong transaction. |

## Đăng nhập

- Email và mật khẩu bắt buộc. Chuẩn hóa email theo đăng ký, giữ nguyên mật khẩu và kiểm tra bằng BCrypt.
- Email không tồn tại hoặc sai mật khẩu cùng trả “Email hoặc mật khẩu không chính xác.”
- Backend lấy role từ database. JWT HS256 có hạn mặc định 1800 giây. Backend xác minh chữ ký, issuer, hạn dùng, trạng thái và phiên bản token. Token trước V3 cần đăng nhập lại.
- Schema stockflow_mini_test dùng issuer stockflow-test. Development giữ issuer stockflow để duy trì tương thích của phiên hiện tại.
- ADMIN vào `/admin/dashboard`. STAFF vào `/staff/dashboard`. Frontend xác minh phiên qua `/api/v1/auth/me` khi tải lại.
- Giới hạn đăng nhập sai và đăng ký công khai riêng biệt. Mật khẩu, hash, secret và token không được ghi log. Access token chỉ được trả khi đăng nhập thành công.

## Phân quyền

| ID | Quy tắc |
| --- | --- |
| BR-RBAC-01 | Hai role cố định: ADMIN là chủ cửa hàng, STAFF là nhân viên kho. |
| BR-RBAC-02 | Một ADMIN sau bootstrap. API hồ sơ và quản lý tài khoản không được cung cấp thao tác đổi role hoặc nâng quyền. |
| BR-RBAC-03 | API nghiệp vụ yêu cầu xác thực. Chỉ Health Check, đăng ký và đăng nhập là công khai. |
| BR-RBAC-04 | Protected API yêu cầu tài khoản ACTIVE và JWT có phiên bản hiện hành. |
| BR-RBAC-05 | ADMIN quản lý nghiệp vụ theo ma trận quyền và tuân thủ validation, transaction và quy tắc tồn kho. |
| BR-RBAC-06 | STAFF vận hành kho theo ma trận quyền. Sửa hoặc hủy phiếu nháp chịu điều kiện sở hữu và trạng thái của từng module. |
| BR-RBAC-07 | Backend quyết định quyền. Guard và sidebar React giới hạn nội dung hiển thị theo vai trò đã xác minh. |
| BR-RBAC-08 | Trả 401 khi phiên thiếu hoặc không hợp lệ. Trả 403 khi phiên hợp lệ nhưng thao tác bị cấm. |
| BR-RBAC-09 | Backend lấy vai trò hiện tại từ MySQL và danh tính từ SecurityContext khi xử lý yêu cầu. |
| BR-RBAC-10 | Endpoint và phương thức HTTP chưa được cấp quyền rõ ràng bị từ chối mặc định, kể cả trong namespace ADMIN. |

Xem [ma trận quyền](permission-matrix.md) để biết phạm vi hiện tại và quyền dự kiến.

## Đăng xuất và kết thúc phiên

| ID | Quy tắc |
| --- | --- |
| BR-LOGOUT-01 | ADMIN và STAFF có phiên hợp lệ đều được đăng xuất. |
| BR-LOGOUT-02 | Hủy hộp thoại giữ nguyên phiên và không gửi yêu cầu. Xác nhận gọi API đăng xuất. |
| BR-LOGOUT-03 | Backend tăng `token_version` có điều kiện theo phiên bản trong JWT đã xác minh và trạng thái ACTIVE. |
| BR-LOGOUT-04 | Đăng xuất thu hồi toàn bộ JWT thuộc phiên bản cũ của tài khoản, kể cả ở thiết bị hoặc tab khác. |
| BR-LOGOUT-05 | Trình duyệt xóa token StockFlow và thông tin phiên trong AuthContext. |
| BR-LOGOUT-06 | Khi kết thúc phiên, đưa người dùng về /login bằng replace. |
| BR-LOGOUT-07 | Token cũ nhận 401 khi gọi protected API. Route guard chặn các trang yêu cầu đăng nhập. |
| BR-LOGOUT-08 | Đăng xuất giữ nguyên vai trò, trạng thái và mật khẩu của tài khoản. |
| BR-LOGOUT-09 | Nếu API lỗi hoặc không phản hồi, xóa phiên cục bộ và thông báo chưa xác nhận thu hồi phía máy chủ. |
| BR-LOGOUT-10 | Tài khoản ACTIVE đăng nhập lại nhận JWT theo phiên bản hiện hành. |

## Thông tin cá nhân

| ID | Quy tắc |
| --- | --- |
| BR-PROFILE-01 | ADMIN và STAFF chỉ xem hồ sơ của mình. Backend lấy ID từ SecurityContext. |
| BR-PROFILE-02 | PUT thay thế ba trường chỉnh sửa: fullName, phone, address. fullName bắt buộc. Phone và address thiếu, null hoặc rỗng sẽ được xóa. |
| BR-PROFILE-03 | ID, email đăng nhập, role, trạng thái và các mốc thời gian chỉ đọc. |
| BR-PROFILE-04 | Payload chứa trường ngoài danh sách cho phép bị từ chối với 400. Response không chứa mật khẩu, hash hoặc token_version. |
| BR-PROFILE-05 | Họ tên được trim, dài 2–100 ký tự và hỗ trợ tiếng Việt. |
| BR-PROFILE-06 | Số điện thoại không bắt buộc. Sau khi bỏ khoảng trắng, số bắt đầu bằng 0 hoặc +84, theo sau là 9 chữ số với chữ số đầu khác 0. Lưu kiểu VARCHAR và cho phép trùng giữa các tài khoản. |
| BR-PROFILE-07 | Địa chỉ không bắt buộc, được trim, dài tối đa 255 ký tự và hỗ trợ tiếng Việt. |
| BR-PROFILE-08 | Sửa hồ sơ giữ nguyên JWT và dữ liệu bảo mật. Header và avatar dùng tên mới sau khi API xác nhận. |
| BR-PROFILE-09 | Cả thao tác đọc và ghi yêu cầu tài khoản ACTIVE và phiên bản token hiện hành. |
| BR-PROFILE-10 | Chỉ đổi updated_at khi ít nhất một trường hồ sơ đổi giá trị sau chuẩn hóa. created_at giữ nguyên. |

## Đổi mật khẩu

| ID | Quy tắc |
| --- | --- |
| BR-PASSWORD-01 | ADMIN và STAFF ACTIVE đổi mật khẩu tài khoản của chính mình, xác định từ SecurityContext. |
| BR-PASSWORD-02 | currentPassword, newPassword và confirmPassword bắt buộc. Giữ nguyên ký tự người dùng nhập. Payload có trường lạ nhận 400. |
| BR-PASSWORD-03 | Xác minh mật khẩu hiện tại bằng BCrypt. Sai mật khẩu trả 400 và giữ phiên. |
| BR-PASSWORD-04 | Mật khẩu mới dùng cùng chính sách đăng ký: 8–72 ký tự theo độ dài Java/TypeScript, tối đa 72 byte UTF-8, hỗ trợ Unicode. |
| BR-PASSWORD-05 | Mật khẩu mới và xác nhận phải khớp chính xác. |
| BR-PASSWORD-06 | Mật khẩu mới phải khác mật khẩu hiện tại theo BCrypt. |
| BR-PASSWORD-07 | Database chỉ lưu BCrypt hash mới. Response chỉ có thông báo kết quả. |
| BR-PASSWORD-08 | Một transaction cập nhật password_hash, token_version và updated_at nguyên tử. |
| BR-PASSWORD-09 | Tăng token_version thu hồi các JWT hiện có. Client xóa phiên và yêu cầu đăng nhập lại. |
| BR-PASSWORD-10 | Chỉ ba cột trên được cập nhật. Role, status, email, hồ sơ và dữ liệu phê duyệt được giữ nguyên. |
| BR-PASSWORD-11 | Mỗi ID tài khoản có cửa sổ cố định 5 phút từ lần bắt đầu xác minh đầu tiên. Sau 5 lần xác minh sai, yêu cầu kế tiếp trả 429 đến khi cửa sổ hết hạn. Đăng nhập lại không đặt lại bộ đếm. Bộ đếm nằm trong bộ nhớ một tiến trình (tối đa 10.000 tài khoản trong các cửa sổ đang hoạt động), mất khi backend khởi động lại. |
| BR-PASSWORD-12 | Khóa dòng users và kiểm tra lại trạng thái, phiên bản JWT trước khi xác minh mật khẩu. Các thao tác khóa, logout và sửa hồ sơ dùng chung bản ghi. |
| BR-PASSWORD-13 | Validation giữ phiên. JWT vô hiệu nhận 401. Khi lỗi mạng hoặc lỗi máy chủ chưa rõ kết quả, client hướng dẫn kiểm tra bằng đăng nhập lại và không tự gửi lại. |
## Danh sách danh mục

| ID | Quy tắc |
| --- | --- |
| BR-CAT-01 | Danh mục dùng để phân loại sản phẩm trong kho. |
| BR-CAT-02 | ID do MySQL cấp. Mã và tên duy nhất theo collation. Mô tả có thể NULL. |
| BR-CAT-03 | Trạng thái chỉ nhận ACTIVE hoặc INACTIVE, mặc định ACTIVE. |
| BR-CAT-04 | ADMIN có phiên hợp lệ xem được cả hai trạng thái. |
| BR-CAT-05 | STAFF có phiên hợp lệ chỉ nhận ACTIVE, lọc tại truy vấn MySQL. |
| BR-CAT-06 | API yêu cầu tài khoản ACTIVE và JWT hiện hành. |
| BR-CAT-07 | Sắp xếp created_at DESC, sau đó id DESC. |
| BR-CAT-08 | Không có dữ liệu trả 200 với `content` rỗng và metadata phân trang đúng. |
| BR-CAT-09 | Đọc danh sách không cập nhật timestamp. Quyền ghi được cấp rõ theo từng nghiệp vụ. |
| BR-CAT-10 | Task 16–19 tái sử dụng bảng và module hiện tại. Quan hệ với sản phẩm sẽ được đặc tả riêng. |
| BR-CAT-11 | Lỗi theo hợp đồng code/message/errors hiện có. HTTP 401 cho phiên vô hiệu, 403 cho yêu cầu đã xác thực nhưng bị cấm và 500 cho lỗi hệ thống. |
| BR-CAT-12 | Chỉ ADMIN ACTIVE có JWT hợp lệ được tạo danh mục. |
| BR-CAT-13 | ADMIN nhập mã 1–30 ký tự ASCII gồm chữ cái, chữ số, gạch ngang hoặc gạch dưới. Trim hai đầu và viết hoa theo Locale.ROOT. |
| BR-CAT-14 | Tên bắt buộc, trim hai đầu, tối đa 100 điểm mã Unicode, giữ nguyên dấu và hoa/thường. Unique theo collation của MySQL. |
| BR-CAT-15 | Mô tả tùy chọn, trim hai đầu, tối đa 500 điểm mã Unicode. Giá trị thiếu hoặc trắng lưu NULL. |
| BR-CAT-16 | Backend tạo danh mục với trạng thái ACTIVE. |
| BR-CAT-17 | Request chỉ nhận code, name và description. MySQL sinh ID; backend gán cùng mốc UTC cho createdAt và updatedAt. Trường lạ trả 400. |
| BR-CAT-18 | Mã và tên duy nhất với mọi trạng thái. Mã hoặc tên trùng trả 409. Unique constraint xử lý cả yêu cầu đồng thời. |
| BR-CAT-19 | Một transaction lưu danh mục. Lỗi ghi làm rollback. |
| BR-CAT-20 | POST thành công trả 201 và CategoryResponse. UI đóng modal, hiển thị thông báo, tải lại GET và tính chỉ số từ danh sách mới. |
| BR-CAT-21 | POST lỗi giữ dữ liệu form nếu phiên còn hợp lệ. Mất phản hồi báo chưa xác nhận được kết quả. GET lỗi sau 201 chỉ thử lại GET. |
| BR-CAT-22 | Chỉ ADMIN ACTIVE có JWT hợp lệ được chỉnh sửa danh mục. |
| BR-CAT-23 | PUT xác định danh mục theo ID dương trên URL. ID sai trả 400, ID hợp lệ nhưng không có dữ liệu trả 404. |
| BR-CAT-24 | PUT thay thế name và description. Các trường khác, gồm id, code, status và timestamps, bị từ chối trong request body. |
| BR-CAT-25 | Tên giữ quy tắc trim, Unicode và tối đa 100 điểm mã. Tên trùng với danh mục khác bị từ chối, kể cả INACTIVE. |
| BR-CAT-26 | Mô tả giữ quy tắc tối đa 500 điểm mã. Thiếu, null hoặc trắng lưu NULL. |
| BR-CAT-27 | ADMIN chỉnh sửa được cả ACTIVE và INACTIVE. Trạng thái giữ nguyên. |
| BR-CAT-28 | createdAt giữ nguyên. updatedAt chỉ đổi khi dữ liệu chuẩn hóa thực sự đổi. Không đổi dữ liệu vẫn trả 200. |
| BR-CAT-29 | Tên được kiểm tra với ID khác và unique index là lớp quyết định khi cạnh tranh. Trùng tên trả 409. |
| BR-CAT-30 | Ghi trên entity hiện có trong một transaction. Ghi lỗi rollback. |
| BR-CAT-31 | Khóa dòng tuần tự hóa các lần ghi cùng ID. Lần ghi hợp lệ sau cùng thắng. Form mở từ dữ liệu cũ vẫn có thể ghi đè tên và mô tả. |
| BR-CAT-32 | PUT thành công trả 200 và CategoryResponse. UI đóng modal và tải lại GET. Thứ tự vẫn theo created_at DESC, id DESC. |
| BR-CAT-33 | Lỗi giữ form nếu phiên còn hợp lệ. Mất phản hồi báo chưa xác nhận. Lỗi tải lại sau 200 chỉ thử lại GET và phản hồi phiên cũ bị bỏ qua. |
| BR-CAT-34 | Chỉ ADMIN ACTIVE với JWT hiện hành được yêu cầu chuyển trạng thái. |
| BR-CAT-35 | Chuyển ACTIVE sang INACTIVE để ngừng sử dụng, INACTIVE sang ACTIVE để kích hoạt lại. Bản ghi giữ nguyên ID, mã, tên, mô tả và ngày tạo. |
| BR-CAT-36 | Chỉ nhận trạng thái đích ACTIVE hoặc INACTIVE qua PATCH. Trạng thái đã đúng trả 200, giữ nguyên updatedAt. |
| BR-CAT-37 | ADMIN xem cả hai trạng thái. STAFF chỉ thấy ACTIVE do backend lọc. Mã và tên tiếp tục duy nhất khi danh mục INACTIVE. |
| BR-CAT-38 | PATCH và PUT khóa cùng dòng danh mục trong transaction. Lần ghi hợp lệ sau cùng quyết định trạng thái. Ghi lỗi làm rollback. |
| BR-CAT-39 | ADMIN xác nhận trước khi gửi PATCH. Sau 200 tải lại GET để tính chỉ số. Mất phản hồi yêu cầu đối chiếu lại danh sách. |
| BR-CAT-40 | Khi triển khai sản phẩm, danh mục INACTIVE không được dùng cho sản phẩm mới. Quan hệ của các sản phẩm hiện có tiếp tục được giữ. |
| BR-CAT-41 | Tìm chuỗi con trong mã hoặc tên. Trim từ khóa, tối đa 100 điểm mã Unicode. So sánh theo collation V5; %, _ và ! được tìm theo ký tự thực. |
| BR-CAT-42 | ADMIN được lọc mọi trạng thái. STAFF luôn truy vấn ACTIVE trước khi đếm và phân trang. Yêu cầu INACTIVE từ STAFF trả 403. |
| BR-CAT-43 | GET trả trang zero-based với mặc định page 0, size 10. Size 1–100 và offset tối đa 2.147.483.647. Trang vượt kết quả trả 200 và content rỗng. |
| BR-CAT-44 | Giữ thứ tự createdAt DESC, id DESC. Ghi đồng thời có thể dịch chuyển kết quả giữa các lần đọc dùng offset. |
| BR-CAT-45 | Tổng kết quả khớp truy vấn dùng cho phân trang. Thống kê tổng quan theo đúng quyền và độc lập với tìm kiếm, bộ lọc và trang hiện tại. |
| BR-CAT-46 | UI debounce 350 ms. Thay bộ lọc, từ khóa hoặc kích thước trang sẽ về trang đầu; đổi dữ liệu làm trang vượt phạm vi sẽ về trang cuối hợp lệ. |
| BR-CAT-47 | Hiển thị riêng trạng thái chưa có danh mục, không khớp bộ lọc và lỗi tải dữ liệu. |

## Sản phẩm

| ID | Quy tắc |
| --- | --- |
| BR-PRODUCT-01 | ID tự sinh, mã duy nhất, tên có thể trùng. |
| BR-PRODUCT-02 | Sản phẩm thuộc đúng một danh mục tồn tại; danh mục có thể chứa nhiều sản phẩm. |
| BR-PRODUCT-03 | Trạng thái sản phẩm là ACTIVE hoặc INACTIVE. Sản phẩm được giữ lại khi ngừng kinh doanh. |
| BR-PRODUCT-04 | ADMIN xem cả hai trạng thái. |
| BR-PRODUCT-05 | STAFF chỉ nhận ACTIVE từ truy vấn backend. |
| BR-PRODUCT-06 | Trạng thái danh mục độc lập với sản phẩm. API chỉ trả ID và tên danh mục gắn với sản phẩm được phép xem. |
| BR-PRODUCT-07 | Giá nhập tham chiếu và giá bán là DECIMAL không âm. Giá nhập tham chiếu độc lập với giá vốn phiếu nhập. |
| BR-PRODUCT-08 | Thứ tự mặc định là created_at DESC, id DESC. |
| BR-PRODUCT-09 | GET danh sách chỉ đọc và giữ nguyên updatedAt. |
| BR-PRODUCT-10 | Danh sách rỗng trả 200 và []. Giao diện hiển thị “Chưa có sản phẩm”. |
| BR-PRODUCT-11 | Tồn kho thực tế thuộc nghiệp vụ kho riêng. |
| BR-PRODUCT-12 | Ngưỡng tối thiểu thuộc Task 28. |
| BR-PRODUCT-13 | Task 21–28 tái sử dụng module sản phẩm. |
| BR-PRODUCT-14 | Chỉ ADMIN được tạo sản phẩm. STAFF gọi POST nhận 403. |
| BR-PRODUCT-15 | Mã bắt buộc, trim, viết hoa Locale.ROOT, tối đa 30 ký tự ASCII A–Z, 0–9, gạch ngang và gạch dưới. Unique áp dụng cho cả hai trạng thái. |
| BR-PRODUCT-16 | Tên trim, bắt buộc, tối đa 150 điểm mã Unicode và được trùng nếu mã khác. |
| BR-PRODUCT-17 | categoryId là số nguyên dương và phải trỏ tới danh mục ACTIVE trong transaction tạo. |
| BR-PRODUCT-18 | Đơn vị tính trim, bắt buộc và tối đa 30 điểm mã Unicode. |
| BR-PRODUCT-19 | Hai mức giá bắt buộc, không âm, tối đa 13 chữ số nguyên và 2 chữ số thập phân, xử lý bằng BigDecimal. |
| BR-PRODUCT-20 | Mô tả trim, tối đa 500 điểm mã Unicode và lưu NULL nếu thiếu hoặc trắng. |
| BR-PRODUCT-21 | Sản phẩm mới luôn ACTIVE. |
| BR-PRODUCT-22 | ID, trạng thái và timestamps do hệ thống quản lý. Payload có trường ngoài hợp đồng trả 400. |
| BR-PRODUCT-23 | Tạo sản phẩm trong một transaction, lỗi ghi rollback. |
| BR-PRODUCT-24 | Mã trùng đồng thời được unique index giải quyết, một yêu cầu nhận 201 và yêu cầu còn lại nhận 409. |
| BR-PRODUCT-25 | Create và đổi trạng thái danh mục khóa cùng dòng. Transaction lấy khóa sau đọc trạng thái đã commit của transaction trước. |
| BR-PRODUCT-26 | POST tạo thông tin sản phẩm. Số lượng tồn và ngưỡng tối thiểu thuộc nghiệp vụ riêng. |
| BR-PRODUCT-27 | Đọc chi tiết sản phẩm theo ID qua API. |
| BR-PRODUCT-28 | ADMIN xem chi tiết cả ACTIVE và INACTIVE. |
| BR-PRODUCT-29 | STAFF chỉ truy vấn được chi tiết sản phẩm ACTIVE. |
| BR-PRODUCT-30 | ID hợp lệ nhưng không tồn tại và sản phẩm ngoài phạm vi STAFF đều trả 404 PRODUCT_NOT_FOUND. |
| BR-PRODUCT-31 | Danh mục INACTIVE không làm ẩn chi tiết của sản phẩm ACTIVE. |
| BR-PRODUCT-32 | Đọc chi tiết giữ nguyên dữ liệu, trạng thái và updatedAt. |
| BR-PRODUCT-33 | Mỗi lần mở modal gọi GET mới. |
| BR-PRODUCT-34 | Modal hiển thị thông tin ProductResponse ở chế độ chỉ đọc. |
| BR-PRODUCT-35 | Chỉ ADMIN được PUT sản phẩm. |
| BR-PRODUCT-36 | ADMIN có thể sửa sản phẩm ACTIVE và INACTIVE. |
| BR-PRODUCT-37 | Mã sản phẩm bất biến khi sửa. |
| BR-PRODUCT-38 | PUT thay thế toàn bộ nhóm trường tên, danh mục, đơn vị, giá nhập, giá bán và mô tả. |
| BR-PRODUCT-39 | Tên trim, bắt buộc, tối đa 150 điểm mã Unicode và được phép trùng. |
| BR-PRODUCT-40 | Giữ categoryId hiện tại dù INACTIVE. Đổi danh mục yêu cầu đích tồn tại và ACTIVE trong transaction. |
| BR-PRODUCT-41 | Đơn vị tính trim, bắt buộc và tối đa 30 điểm mã Unicode. |
| BR-PRODUCT-42 | Dùng quy tắc giá Task 21. Hai mức giá bắt buộc và không âm. |
| BR-PRODUCT-43 | Mô tả trim, tối đa 500 điểm mã Unicode và lưu NULL nếu thiếu hoặc trắng. |
| BR-PRODUCT-44 | Giữ ID, mã, trạng thái, ngày tạo. Backend tự gán updatedAt. |
| BR-PRODUCT-45 | Request tương đương trả 200 và giữ updatedAt. So sánh giá theo giá trị số. |
| BR-PRODUCT-46 | PUT trong một transaction, lỗi ghi rollback. |
| BR-PRODUCT-47 | Cập nhật cùng sản phẩm theo thứ tự khóa dòng. Lần ghi hợp lệ sau cùng thắng. |
| BR-PRODUCT-48 | PUT đổi danh mục khóa cùng danh mục đích với thao tác đổi trạng thái danh mục. |
| BR-PRODUCT-49 | Sửa sản phẩm giữ số dòng, ID và thứ tự theo ngày tạo. |
| BR-PRODUCT-50 | Sản phẩm dùng hai trạng thái ACTIVE và INACTIVE. |
| BR-PRODUCT-51 | Chỉ ADMIN được PATCH trạng thái sản phẩm. |
| BR-PRODUCT-52 | Ngừng kinh doanh đặt INACTIVE, giữ thông tin và ID. Chỉ trạng thái và updatedAt thay đổi. |
| BR-PRODUCT-53 | Kinh doanh trở lại đặt ACTIVE trên cùng bản ghi và mã. |
| BR-PRODUCT-54 | Trạng thái danh mục hiện tại độc lập với trạng thái sản phẩm. Quy tắc danh mục đích ACTIVE khi tạo hoặc chuyển vẫn áp dụng. |
| BR-PRODUCT-55 | ADMIN xem cả hai trạng thái. STAFF chỉ thấy ACTIVE khi tải danh sách, chi tiết ngoài phạm vi trả PRODUCT_NOT_FOUND. |
| BR-PRODUCT-56 | Unique code tiếp tục giữ mã sản phẩm INACTIVE. |
| BR-PRODUCT-57 | PATCH gửi trạng thái đích. Nếu trạng thái đã đúng, trả 200 và giữ updatedAt. |
| BR-PRODUCT-58 | Đổi trạng thái thực hiện trong một transaction. Lỗi ghi làm rollback. |
| BR-PRODUCT-59 | Các PATCH cùng ID tuần tự hóa bằng khóa dòng. Trạng thái đích của lần ghi hợp lệ sau cùng được giữ. |
| BR-PRODUCT-60 | PUT và PATCH khóa cùng Product và ghi nhóm trường riêng. |
| BR-PRODUCT-61 | Bộ đếm lấy từ GET sau ghi, phù hợp với phạm vi vai trò. |
| BR-PRODUCT-62 | API giữ bản ghi vật lý. |
| BR-PRODUCT-63 | Xử lý tồn kho, lịch sử và giá vốn của sản phẩm INACTIVE thuộc nghiệp vụ kho riêng. |
| BR-PRODUCT-64 | Keyword khớp một phần mã hoặc tên. Bỏ khoảng trắng hai đầu, giữ khoảng trắng bên trong, giới hạn 100 điểm mã Unicode sau chuẩn hóa. |
| BR-PRODUCT-65 | So khớp theo collation MySQL hiện có. Dấu %, _ và ! trong keyword được so khớp theo nghĩa đen. |
| BR-PRODUCT-66 | MySQL áp dụng phạm vi ACTIVE cho STAFF trước khi trả kết quả. Trạng thái danh mục độc lập. |
| BR-PRODUCT-67 | Tìm kiếm chỉ đọc, giữ thứ tự ngày tạo và ID giảm dần. Keyword rỗng trả danh sách theo quyền. Không khớp trả HTTP 200 và mảng rỗng. |
| BR-PRODUCT-68 | Thống kê tính trên toàn bộ phạm vi vai trò. STAFF không nhận số lượng INACTIVE. Số kết quả tìm kiếm được hiển thị riêng. |
| BR-PRODUCT-69 | Giữ keyword sau khi thêm, sửa hoặc đổi trạng thái. Sau lưu, tải lại kết quả và thống kê. Phản hồi từ truy vấn hoặc phiên cũ không được áp dụng. |
| BR-PRODUCT-70 | Category ID là số nguyên dương trong phạm vi Long, trạng thái chỉ nhận ACTIVE hoặc INACTIVE. Tham số bỏ trống tường minh hoặc sai định dạng trả 400. ID hợp lệ nhưng không có sản phẩm phù hợp trả 200 và mảng rỗng. |
| BR-PRODUCT-71 | Keyword, danh mục và trạng thái kết hợp theo AND. Nhánh mã hoặc tên luôn nằm trong cùng nhóm OR bên dưới phạm vi vai trò. STAFF yêu cầu INACTIVE nhận 403 và giữ phiên. |
| BR-PRODUCT-72 | Danh mục INACTIVE vẫn có thể chứa sản phẩm ACTIVE. Dropdown ADMIN nhận mọi danh mục. Dropdown STAFF nhận danh mục ACTIVE và danh mục INACTIVE còn ít nhất một sản phẩm ACTIVE, chỉ với ID và tên. |
| BR-PRODUCT-73 | Dropdown và thống kê độc lập với điều kiện lọc. Danh sách giữ thứ tự ngày tạo và ID giảm dần. |
| BR-PRODUCT-74 | URL giữ ba điều kiện sau khi lưu, Reload và Back/Forward. Đổi Select áp dụng cùng keyword đang nhập. Nếu danh mục vừa mất khỏi phạm vi, hiển thị nhãn trung tính và giữ tiêu chí cho đến khi người dùng xóa. |
| BR-PRODUCT-75 | Phân quyền, tìm kiếm và lọc áp dụng trước sort và giới hạn trang tại MySQL. Tổng trên trang đếm theo cùng điều kiện. |
| BR-PRODUCT-76 | Page bắt đầu từ 0, size mặc định 10 và từ 1 đến 100. Một tiêu chí sort trong whitelist và ID giảm dần bảo đảm thứ tự xác định. |
| BR-PRODUCT-77 | Giữ điều kiện truy vấn trong URL. Thay keyword, danh mục, trạng thái, size hoặc sort đưa về page 0. Đặt lại giữ size. |
| BR-PRODUCT-78 | POST thành công đưa về page 0. PUT và PATCH giữ page nếu hợp lệ. Khi trang không còn, ứng dụng tự phục hồi một lần và giữ các điều kiện còn lại. |
| BR-PRODUCT-79 | Ngưỡng tồn tối thiểu là cấu hình theo đơn vị tính của sản phẩm. Giá trị là số nguyên từ 0 đến 2147483647. Giá trị 0 nghĩa là chưa thiết lập ngưỡng. |
| BR-PRODUCT-80 | POST bỏ trường minimumStock dùng 0. PUT bỏ trường giữ giá trị hiện hành. JSON null và các kiểu khác số nguyên trả 400. |
| BR-PRODUCT-81 | ADMIN chỉnh ngưỡng qua POST hoặc PUT theo quy tắc danh mục và trạng thái hiện hành. STAFF đọc ngưỡng trên sản phẩm ACTIVE trong phạm vi vai trò. Khi đổi đơn vị, kiểm tra lại ngưỡng và giữ nguyên lượng đã nhập. |
| BR-PRODUCT-82 | PUT dùng transaction và khóa dòng hiện có. No-op giữ updatedAt. PATCH trạng thái giữ ngưỡng, thống kê tiếp tục đếm theo trạng thái và nghiệp vụ tồn kho thực tế chưa được áp dụng. |

## Quản lý nhà cung cấp

| Mã | Quy tắc |
| --- | --- |
| BR-SUPPLIER-01 | ADMIN đọc và quản lý nhà cung cấp ở hai trạng thái. STAFF chỉ đọc ACTIVE. Chi tiết của bản ghi INACTIVE và ID không tồn tại cùng trả 404 cho STAFF. |
| BR-SUPPLIER-02 | Tạo mới gán ACTIVE. Mã được chuẩn hóa trước khi kiểm tra duy nhất. Tên được phép trùng. Điện thoại và mã số thuế là chuỗi. |
| BR-SUPPLIER-03 | PUT chỉ sửa các trường thông tin nghiệp vụ. ID, mã, trạng thái và thời gian tạo là các trường được bảo vệ. |
| BR-SUPPLIER-04 | PATCH chỉ nhận ACTIVE hoặc INACTIVE. Ngừng sử dụng giữ bản ghi và mã duy nhất. PUT và PATCH khóa cùng dòng. No-op giữ thời gian cập nhật. |
| BR-SUPPLIER-05 | Keyword tìm chuỗi con theo mã, tên, điện thoại hoặc email. Các ký tự wildcard được so khớp theo nghĩa đen. STAFF yêu cầu INACTIVE nhận 403. |
| BR-SUPPLIER-06 | Danh sách sắp theo thời gian tạo và ID giảm dần. Phân trang và đếm áp dụng cùng bộ lọc tại MySQL. Thống kê toàn phạm vi vai trò độc lập với bộ lọc. |
| BR-SUPPLIER-07 | URL giữ điều kiện truy vấn. POST về trang đầu. PUT và PATCH giữ trang hợp lệ, phục hồi một lần nếu trang hiện tại đã mất. Khi kết quả ghi chưa rõ, tải lại bằng GET. |

## Hiển thị nhân viên

| Mã | Quy tắc |
| --- | --- |
| BR-EMP-01 | Một nhân viên kho tương ứng với một tài khoản STAFF. Danh sách và thống kê không tính ADMIN. |
| BR-EMP-02 | Chỉ ADMIN đang ACTIVE với JWT hợp lệ được truy cập danh sách và thống kê. STAFF tiếp tục dùng hồ sơ cá nhân. |
| BR-EMP-03 | Danh sách hỗ trợ PENDING, ACTIVE, REJECTED và LOCKED. Hiển thị theo thứ tự ID giảm dần đã dùng trong API tài khoản. |
| BR-EMP-04 | DTO giới hạn dữ liệu trả về. Điện thoại là chuỗi nullable. |
| BR-EMP-05 | Không trả mật khẩu, password hash, token version hoặc secret. |
| BR-EMP-06 | Thống kê đếm toàn bộ STAFF trên MySQL. Tổng là số tài khoản trong bốn trạng thái, độc lập với bộ lọc và phân trang. |
| BR-EMP-07 | Hai GET chỉ đọc, giữ nguyên trạng thái, token version và thời điểm cập nhật. |
| BR-EMP-08 | Giữ tìm tên hoặc email, lọc và phân trang đã có. |
| BR-EMP-09 | Giữ phê duyệt và từ chối theo quy tắc tài khoản hiện hành. |
| BR-EMP-10 | Giữ khóa, mở khóa và cơ chế thu hồi phiên hiện hành. |
| BR-EMP-11–24 | ADMIN tạo STAFF ACTIVE với metadata kích hoạt từ phiên hiện tại. Email dùng chung ràng buộc duy nhất của users. Mật khẩu do ADMIN nhập, lưu BCrypt, thay đổi tự nguyện theo quyết định giữ V8. Trường hệ thống do server xác định trong transaction. |
| BR-EMP-25–40 | ADMIN chỉ sửa họ tên, số điện thoại và địa chỉ của STAFF. PUT chịu khóa dòng và giữ phiên, trạng thái, credential và metadata phê duyệt. No-op giữ thời điểm cập nhật. |
| BR-EMP-41–57 | ADMIN khóa STAFF ACTIVE hoặc mở khóa STAFF LOCKED. Khóa tăng version trong cùng transaction. Mở khóa giữ version, JWT cũ vẫn hết hiệu lực. Trạng thái sai trả 409. |
| BR-EMP-58–76 | ADMIN tìm STAFF theo chuỗi con của tên, email hoặc điện thoại, lọc bốn trạng thái và phân trang tại MySQL theo ID giảm dần. Metadata phản ánh bộ lọc. Statistics đếm toàn bộ STAFF. URL giữ điều kiện. Mutation thành công tải lại dữ liệu theo phạm vi hiện tại. |
