# Thay đổi phần thực hiện

## 2026-12-08

- Bỏ khóa mã mốc cũ: dùng nguyên mã Execution trả về khi lập lệnh chi, vẫn khóa khi chưa đọc được mốc.
- Nối panel lệnh chi với API gửi ngân hàng, đọc trạng thái, đối soát và thử lại cùng lệnh. Chỉ người có quyền thanh toán thao tác được; xác nhận gửi có khóa nhấp kép.
- Sau timeout, đọc trạng thái lưu ở Payment và hướng dẫn đối soát; không tự suy ra thành công hay gửi một lệnh mới. Hiển thị trạng thái ngân hàng riêng với trạng thái lệnh chi.
