# Xác nhận ký số mô phỏng

Dùng tài khoản demo `owner@novaan.vn` trên stack local. Chuẩn bị ba hợp đồng thử đã thống nhất, có PDF và đến lượt tài khoản này ký. Dùng backend Signing từ PR đi kèm.

1. Ở mỗi hợp đồng, chọn một phương thức số và bấm **Gửi yêu cầu ký**. Màn hợp đồng chuyển sang trạng thái chờ.
2. Bấm **Mở thiết bị mô phỏng**. Tab mới mở đúng yêu cầu vừa gửi và dùng tài khoản đang đăng nhập. Giữ tab hợp đồng để xem trạng thái.
3. Với **USB Token**, bấm cắm token ảo. Thử PIN sai `0000` rồi nhập PIN demo `1234` để duyệt.
4. Với **VNPT SmartCA**, kiểm tra hợp đồng trong tab thiết bị rồi bấm **Duyệt yêu cầu ký**.
5. Với **Viettel MySign**, mở hộp tin nhắn mô phỏng và nhập OTP của giao dịch đang mở. Desktop chỉ nhận trạng thái.
6. Sau khi duyệt, hai tab chỉ báo **Đã ký** khi dịch vụ Signing ghi nhận chữ ký. Kiểm tra người ký tiếp theo trong trình tự. Nếu tạo lại yêu cầu, mở lại liên kết cũ và kiểm tra tab cũ không cho duyệt giao dịch mới.

Kịch bản `signing-device-confirmation.scenario.json` chụp trang thiết bị mô phỏng. Chạy bằng `pnpm screenshots --scenario docs/kich-ban/signing-device-confirmation.scenario.json`. Các test trong `src/features/signing` kiểm tra quyền ký, mã sai, hết hạn, liên kết cũ và việc tab hợp đồng tự cập nhật sau khi thiết bị ký xong.
