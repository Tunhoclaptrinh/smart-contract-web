# Nộp chứng từ và duyệt mốc

Dùng `supplier@phuminh.vn` và `owner@novaan.vn` với mật khẩu demo `Passw0rd!` trên stack local. Chạy `node scripts/e2e.mjs` ở `btl-backend` để có hợp đồng ký mới. Chọn một mốc còn chờ chứng từ của nhà cung cấp. Chuẩn bị tệp PDF có nội dung và lấy số tiền của mốc, tên/mã số thuế của hai bên từ hợp đồng.

1. Đăng nhập nhà cung cấp, mở hợp đồng mới từ Thực hiện hợp đồng, chọn Mở khu làm việc ở mốc. Màn hiện tiền, trạng thái, điều kiện và danh sách chứng từ cần nộp của nhà cung cấp.
2. Chọn chứng từ thường, chọn tệp PDF rồi bấm Nộp chứng từ. Màn xác nhận đã ghi, liệt kê tên tệp, mã SHA-256 và trạng thái chưa xác minh.
3. Chọn Hóa đơn, chọn tệp rồi bấm Nhập chi tiết hóa đơn. Nhập ký hiệu, số, ngày ký hoặc ngày sau ký, mã số thuế hai bên, tiền trước thuế, thuế suất và VAT. Tổng theo đồng cập nhật từ hai trường tiền.
4. Thử tổng lệch giá trị mốc. Biểu mẫu báo lỗi và vẫn giữ dữ liệu để sửa. Sửa tổng cho đúng rồi nộp. Danh sách đã ghi hiển thị dữ liệu hóa đơn và điều kiện cập nhật sau khi API trả thành công.
5. Dùng thành viên bên mua có vai trò phê duyệt được khai báo cho mốc. Khi đến lượt, mở mục Duyệt mốc và bấm Phê duyệt. API chỉ ghi một lần theo vai trò. Sau lần duyệt cuối mốc chờ decision chấm.
6. Mở lại mốc bằng tài khoản chỉ có quyền đọc. Màn cho xem thông tin đã ghi và ẩn các thao tác không có quyền.

Bản stack hiện ghi metadata và mã băm. Việc tải lại tệp gốc và xác minh còn phụ thuộc tích hợp signing. Phần đọc cho ảnh chạy bằng `pnpm screenshots --scenario docs/kich-ban/execution-evidence.scenario.json`.
