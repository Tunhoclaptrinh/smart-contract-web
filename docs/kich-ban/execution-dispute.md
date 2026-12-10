# Tranh chấp mốc

Dùng `supplier@phuminh.vn` và `owner@novaan.vn` với mật khẩu demo `Passw0rd!` trên stack local. Để ghi thao tác, dùng một hợp đồng mới tạo qua `node scripts/e2e.mjs` và mốc đang mở. Thay mã và số mốc trong URL dưới đây bằng mã ở bước 2 của E2E.

1. Đăng nhập nhà cung cấp và mở `/contracts/<mã>/milestones/<số>/dispute`. Màn hiện nội dung tranh chấp hoặc trạng thái chưa có tranh chấp.
2. Nhập lý do và bấm Mở tranh chấp. Màn xác nhận đã mở, hiển thị lý do và ẩn nút mở thêm. Mốc chuyển Tạm giữ.
3. Vẫn là nhà cung cấp, kiểm tra phần xử lý. Nút Giải quyết không xuất hiện do quyền này thuộc bên mua.
4. Đăng nhập chủ hợp đồng, trở lại cùng URL, chọn Yêu cầu bổ sung thông tin, ghi chú và gửi. Nội dung mới xuất hiện trong lịch sử, tranh chấp vẫn mở.
5. Chọn Giải quyết, nhập kết luận rồi gửi. Trang hiện Đã giải quyết. Mốc quay về điều kiện còn thiếu hoặc chờ decision chấm.
6. Mở URL bằng tài khoản kiểm toán `auditor@scw.vn`. Quyền truy cập bị chặn.

Phần đọc cho ảnh chạy bằng `pnpm screenshots --scenario docs/kich-ban/execution-dispute.scenario.json`.
