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
