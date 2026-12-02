# Việc cần làm

Dùng tài khoản demo `owner@novaan.vn` hoặc `supplier@phuminh.vn` với mật khẩu demo `Passw0rd!` trên stack local. Stack bật dữ liệu demo có các hợp đồng `CT0103`, `CT0104`.

1. Đăng nhập chủ hợp đồng. Menu Việc cần làm hiện số đỏ khi API trả mục nhóm Đến lượt tôi.
2. Mở `/tasks`. Bảng hiện loại việc, nhóm, hợp đồng, mốc và hạn theo dữ liệu của người đăng nhập.
3. Bấm vào số mốc. Việc cần xử lý tranh chấp mở trang tranh chấp. Các việc của mốc mở khu làm việc chứng từ và duyệt.
4. Đăng nhập tài khoản không có `tasks:read`, ví dụ `auditor@scw.vn`. Menu Việc cần làm bị ẩn và URL trực tiếp bị chặn.

Chạy phần đọc cho ảnh bằng `pnpm screenshots --scenario docs/kich-ban/execution-tasks.scenario.json`.
