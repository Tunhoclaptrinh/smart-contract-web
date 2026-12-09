# Thay đổi phần thực hiện

## 2026-12-10 — payOS QR collection panel

- `QrCollectionPanel` hiển thị mã QR (antd `QRCode`), trạng thái thu tiền, kiểm tra/hủy/tạo lại; tự đối soát mỗi 5 giây khi đang chờ.
- `BankTransferPanel`/`BankTransferActions` chọn theo `GET .../qr-collection/mode` + intent hiện có: QR → panel QR (không có nút chi); simulator → panel cũ; chưa biết chế độ thì không hiện hành động chuyển tiền. (Giao diện cũng xử lý được trường hợp backend báo cả hai, nhưng backend hiện chỉ báo một chế độ.)
- Luôn hiện cảnh báo "thu tiền QR, không phải chi cho nhà cung cấp"; trạng thái `COLLECTED` không bao giờ hiển thị là "tất toán".

## 2026-12-08

- Bỏ khóa mã mốc cũ: dùng nguyên mã Execution trả về khi lập lệnh chi, vẫn khóa khi chưa đọc được mốc.
- Nối panel lệnh chi với API gửi ngân hàng, đọc trạng thái, đối soát và thử lại cùng lệnh. Chỉ người có quyền thanh toán thao tác được; xác nhận gửi có khóa nhấp kép.
- Sau timeout, đọc trạng thái lưu ở Payment và hướng dẫn đối soát; không tự suy ra thành công hay gửi một lệnh mới. Hiển thị trạng thái ngân hàng riêng với trạng thái lệnh chi.
