# Ngoại lệ TV6

Dùng `owner@novaan.vn` có quyền `exceptions:read` và tài khoản nhà cung cấp `supplier@phuminh.vn` trên stack local. Execution hiện có API thao tác ngoại lệ trên từng mốc.

1. Mở `/exceptions` bằng tài khoản được cấp quyền. Mong đợi có khung bảng và thông báo về API danh sách.
2. Đăng nhập bằng nhà cung cấp rồi mở trực tiếp `/exceptions`. Mong đợi màn từ chối quyền và bảng được giấu.

Chạy `pnpm screenshots --scenario docs/kich-ban/tv6-exceptions.scenario.json` để chụp khung được cấp quyền, và `pnpm screenshots --scenario docs/kich-ban/tv6-access.scenario.json` để chụp luồng bị chặn.

Ảnh [Ngoại lệ 1280 px](anh/tv6-exceptions-1280-03-hang-doi.png) · [390 px](anh/tv6-exceptions-390-03-hang-doi.png).
