# Toàn vẹn TV6

Dùng `auditor@scw.vn` và `supplier@phuminh.vn` trên stack local có tài khoản demo. Đăng nhập ít nhất một lần để tạo sự kiện cho audit.

1. Mở `/integrity` bằng kiểm toán viên. Mong đợi có thẻ trạng thái từng nguồn, kèm số mục đã và chưa niêm phong.
2. Bấm **Kiểm tra lại**. Mong đợi kết quả cập nhật và bảng mốc neo vẫn hiển thị cho tài khoản có quyền đọc neo.
3. Đăng nhập bằng nhà cung cấp rồi mở `/integrity`. Mong đợi màn từ chối quyền và dữ liệu chuỗi được giấu.

Chạy `pnpm screenshots --scenario docs/kich-ban/tv6-integrity.scenario.json` để chụp luồng xác minh, và `pnpm screenshots --scenario docs/kich-ban/tv6-access.scenario.json` để chụp luồng bị chặn.

Ảnh [Toàn vẹn 1280 px](anh/tv6-integrity-1280-04-danh-sach-chuoi.png) · [390 px](anh/tv6-integrity-390-04-danh-sach-chuoi.png).
