# Xác nhận ký số mô phỏng

Dùng tài khoản demo `owner@novaan.vn` trên stack local. Chuẩn bị ba hợp đồng thử đã thống nhất, có PDF và đến lượt tài khoản này ký. Dùng backend Signing từ PR đi kèm.

1. Ở mỗi hợp đồng, chọn một phương thức số, bấm **Gửi yêu cầu ký**, rồi bấm **Mở thiết bị ký**. Trang ký đang chờ và chưa ghi nhận chữ ký.
2. Với **USB Token**, bấm cắm token. Thử PIN sai `0000` và kiểm tra thông báo lỗi. Nhập PIN demo `1234` để duyệt.
3. Với **VNPT SmartCA**, kiểm tra hợp đồng trên thiết bị ảo rồi bấm **Duyệt yêu cầu ký**. Giao diện không yêu cầu OTP.
4. Với **Viettel MySign**, mở hộp tin nhắn mô phỏng và nhập OTP của giao dịch đang mở. OTP chỉ hiển thị trong hộp tin nhắn của thiết bị ảo.
5. Sau khi duyệt, trang chỉ báo **Đã ký** khi dịch vụ Signing hoàn tất. Nếu hủy trước khi duyệt, yêu cầu đó kết thúc và lượt ký vẫn chưa hoàn tất.

Kịch bản `signing-device-confirmation.scenario.json` kiểm tra trang thiết bị và lỗi mở yêu cầu khi chưa nhập phiên ký. Chạy bằng `pnpm screenshots --scenario docs/kich-ban/signing-device-confirmation.scenario.json`. Các ảnh trạng thái xác nhận trong thư mục `anh` dùng dữ liệu mô phỏng cố định trên trình duyệt để không ký vào hợp đồng có sẵn.
