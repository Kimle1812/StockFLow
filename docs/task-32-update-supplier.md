# Task 32 — Chỉnh sửa nhà cung cấp

ADMIN có tài khoản ACTIVE được sửa nhà cung cấp ACTIVE và INACTIVE qua `PUT /api/v1/suppliers/{id}`. STAFF vẫn chỉ được đọc các bản ghi ACTIVE. Task 32 dùng bảng suppliers của Flyway V8.

## Dữ liệu và quyền

- Cho sửa `name`, `contactName`, `phone`, `email`, `address`, `taxCode`, `description`.
- Giữ nguyên `id`, `code`, `status`, `createdAt`. Server chỉ đổi `updatedAt` khi có thay đổi thực tế.
- PUT thay thế nhóm trường editable. Tên bắt buộc. Optional bỏ qua, null hoặc rỗng sau trim đều thành NULL. Quy ước này tương tự trường mô tả nullable của PUT sản phẩm. Số điện thoại và mã số thuế vẫn là chuỗi.
- `UpdateSupplierRequest` dùng quy tắc của POST và deserializer chuỗi nghiêm ngặt. Trường ngoài DTO, bao gồm mã, trạng thái, timestamp và role, trả 400.
- CORS cấp GET và PUT trên đường dẫn chi tiết từ origin đã cấu hình. POST danh sách vẫn dành cho ADMIN.

| HTTP | Kết quả |
| --- | --- |
| 200 | Cập nhật thành công hoặc dữ liệu chuẩn hóa giống dữ liệu hiện tại. |
| 400 | ID sai, trường lạ hoặc validation thất bại. |
| 401, 403 | Phiên không hợp lệ hoặc thiếu quyền. |
| 404 | ID hợp lệ nhưng không tồn tại. |
| 500 | Lỗi hệ thống. Client giữ dữ liệu đang nhập khi chưa xác nhận kết quả. |

## Backend

`SupplierController.update` nhận principal và `@Valid` DTO. `SupplierService.update` kiểm tra ADMIN và ID trong transaction. `findByIdForUpdate` dùng `@Lock(PESSIMISTIC_WRITE)`, sinh SQL khóa dòng theo khóa chính. `Supplier.updateDetails` so sánh bảy trường trước khi gán giá trị. Nếu cùng dữ liệu, Hibernate giữ entity sạch, không phát sinh UPDATE. Nếu khác, Hibernate ghi khi transaction flush. Exception làm transaction rollback.

Row lock tuần tự hóa hai PUT cùng dòng. Bản ghi cuối cùng theo lần lưu thành công sau cùng. Việc dùng row lock không ngăn người dùng mở form cũ rồi ghi đè bằng dữ liệu cũ.

## Frontend

`SupplierPage` chỉ hiện nút sửa dựa trên role từ AuthContext. `EditSupplierModal` gọi GET theo ID mỗi lần mở, điền qua `form.setFieldsValue` và giữ snapshot chuẩn hóa để tính dirty state. `SupplierFormFields` và `supplierForm.ts` dùng chung giữa tạo và sửa.

`useRef` giữ request và snapshot. AbortController hủy chờ khi modal bị tháo, còn token và identity bảo vệ phiên hiện hành. PUT chỉ gửi nhóm editable. Sau 200, modal đóng, hiện thông báo thành công và GET danh sách. Khi GET lỗi, nút Thử lại chỉ gọi GET. Khi mất phản hồi PUT, form giữ dữ liệu và cho tải lại danh sách.

## Thực hành Postman trên Test

1. Dùng token ADMIN gọi GET chi tiết, ghi lại code, status, createdAt, updatedAt.
2. Gửi PUT với `{"name":"Tên đã chỉnh","phone":"0901234567"}`, đối chiếu timestamp và trường giữ nguyên. Gửi đúng payload lần nữa để kiểm tra no-op.
3. Thêm code hoặc status vào payload để kiểm tra 400. Dùng token STAFF để kiểm tra 403. Thử ID sai và ID hợp lệ không tồn tại để so sánh 400 với 404.

## Kết quả kiểm thử

- Gradle compile, test và build đạt. Có 87 test PASS, 0 lỗi và 0 bỏ qua. Frontend lint, TypeScript và production build đạt.
- Hibernate log `FOR UPDATE` theo ID. Hai request HTTP thật cùng chờ khóa dòng và trả cùng timestamp khi payload giống nhau. Đếm SQL trước và sau PUT no-op cho thấy số lệnh UPDATE không tăng.
- Edge verify GET mới khi mở lại, readonly code, dirty state, lưu và reload, hủy form, tải lỗi và retry, hai lần bấm chỉ gửi một PUT, cả ACTIVE và INACTIVE, cùng màn hình STAFF. Đã kiểm tra form ở năm kích thước.
- Edge chặn phản hồi PUT sau khi MySQL commit, rồi xác minh nút tải lại chỉ phát sinh GET. Lượt riêng cho PUT 200 thật đi qua và chặn GET kế tiếp. UI giữ thông báo thành công, báo lỗi tải lại, rồi phục hồi bằng GET.
- REG-T31-01 dùng harness trì hoãn resolution của GET với dữ liệu INACTIVE thật do ADMIN đọc. Harness cố tình bỏ qua AbortSignal chỉ trong trang Test. Sau khi đăng nhập STAFF, release Promise và xác nhận chi tiết ADMIN không được render.
- REG-T31-02 dùng Axios adapter Test để giữ AxiosError 401 cùng request config và bearer header cũ. Sau khi phiên khác đã đăng nhập, release 401 rồi xác nhận token hiện hành vẫn tồn tại và GET mới thành công. Source production giữ nguyên Axios interceptor.

## Ôn tập

1. Vì sao mã nhà cung cấp cần giữ nguyên?
2. Vì sao modal sửa cần GET chi tiết trước khi cho lưu?
3. PESSIMISTIC_WRITE bảo vệ hai PUT đồng thời thế nào?
4. Vì sao no-op giữ nguyên updatedAt?
5. Kiểm tra nào bảo vệ phiên mới khỏi kết quả request cũ?

<details>
<summary>Đáp án</summary>

1. Code là định danh nghiệp vụ ổn định và được bảo vệ xuyên suốt vòng đời bản ghi.
2. Dòng trong danh sách có thể cũ và modal cần dữ liệu đầy đủ mới nhất.
3. Hai transaction chờ nhau ở dòng. Form cũ vẫn có thể ghi đè nếu người dùng lưu sau.
4. Timestamp phải phản ánh thay đổi dữ liệu thực tế.
5. Cleanup, AbortSignal, identity và token. Axios 401 còn so sánh header đã gửi với token hiện hành.

</details>
