# Tổng quan TV6

Dùng `owner@novaan.vn` trên stack local có tài khoản demo. Để có số liệu, tạo một hợp đồng mới, ký đủ và kiểm tra execution đã nhận gói có các mốc. Có thể tạo qua `node scripts/e2e.mjs` trong repo backend.

1. Mở `/home`. Mong đợi trình duyệt chuyển tới `/dashboard` và hiển thị lời chào, công việc và thông báo.
2. Kiểm tra giá trị hợp đồng và lịch. Mong đợi giá trị hiển thị theo đồng và ngày hạn lấy từ mốc. Nếu phạm vi đang rỗng, kiểm tra trạng thái biểu đồ chưa có dữ liệu.
3. Bấm **Tháng sau** trên lịch. Mong đợi tháng hiển thị thay đổi.
4. Mở `/dashboard` trong cửa sổ chưa đăng nhập. Mong đợi chuyển về trang đăng nhập.

Tự động chụp hai bước đầu với `pnpm screenshots --scenario docs/kich-ban/tv6-dashboard.scenario.json`.

Luồng chưa đăng nhập có kịch bản `pnpm screenshots --scenario docs/kich-ban/tv6-dashboard-guest.scenario.json`.

Ảnh [Tổng quan 1280 px](anh/tv6-dashboard-1280-04-tong-quan.png) · [390 px](anh/tv6-dashboard-390-04-tong-quan.png).
