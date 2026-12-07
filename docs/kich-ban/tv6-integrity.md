# Toàn vẹn TV6

Dùng stack local đã cấu hình Audit ký neo qua Signing. Đăng nhập ít nhất một lần để tạo sự kiện. Dùng JWT của `sysadmin@scw.vn` gọi `POST /api/v1/audit/anchors` và kiểm phản hồi 201 có `attestation.keyId`. Các bước web dùng `auditor@scw.vn` và `supplier@phuminh.vn`.

1. Mở `/integrity` bằng kiểm toán viên. Mong đợi có thẻ trạng thái từng nguồn, kèm số mục đã và chưa niêm phong. Chuỗi có neo vừa ký hiển thị **Đã xác minh chữ ký** ở dòng **Chữ ký neo**. Neo cũ chỉ lưu nội bộ hiển thị **Neo nội bộ chưa ký** nếu đó là neo đang được đối chiếu.
2. Bấm **Kiểm tra lại**. Mong đợi kết quả cập nhật và bảng mốc neo vẫn hiển thị cho tài khoản có quyền đọc neo.
3. Đăng nhập bằng nhà cung cấp rồi mở `/integrity`. Mong đợi màn từ chối quyền và dữ liệu chuỗi được giấu.

Trên stack thử riêng, tạm dừng Signing rồi bấm **Kiểm tra lại** bằng kiểm toán viên. Chuỗi vừa đối chiếu khớp đầu neo hiển thị **Chờ kiểm chữ ký** và **Tạm thời không tra được khóa**. Bật lại Signing và bấm kiểm tra để thấy lại trạng thái đã xác minh.

Chạy `pnpm screenshots --scenario docs/kich-ban/tv6-integrity.scenario.json` để chụp luồng xác minh, và `pnpm screenshots --scenario docs/kich-ban/tv6-access.scenario.json` để chụp luồng bị chặn.

Ảnh [Toàn vẹn 1280 px](anh/tv6-integrity-1280-04-danh-sach-chuoi.png) · [390 px](anh/tv6-integrity-390-04-danh-sach-chuoi.png).
