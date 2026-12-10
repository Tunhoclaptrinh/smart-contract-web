# TV4 dùng dữ liệu thật khi chạy Vite

Dùng stack BTL local có Identity, Signing, Execution và Decision. Chạy frontend ở
cổng `5183`, trỏ `VITE_API_PROXY` tới gateway của stack. Để trống
`VITE_TV4_DEPENDENCY_FIXTURES` và `VITE_TV4_WORKFLOW_DEMO`.

Dữ liệu trong ảnh là hợp đồng `B010-2026-0002`, mốc 2 Giao hàng, giá trị
400.000.000 đồng. Để tạo dữ liệu tương đương, chạy `scripts/e2e.mjs` của
`btl-backend` qua gateway, lấy mã hợp đồng đã ký rồi làm theo
[kịch bản nộp chứng từ](execution-evidence.md). Thay mã hợp đồng trong đường dẫn
và hai tệp kịch bản nếu stack tạo mã khác.

1. Đăng nhập `supplier@phuminh.vn`, nộp biên bản giao hàng và hóa đơn có tổng
   bằng giá trị mốc. Tải lại trang và kiểm tra hai tệp trong **Chứng từ đã ghi nhận**.
2. Đăng nhập `owner@novaan.vn`, mở **Phê duyệt** của mốc 2 và bấm **Phê duyệt**.
   Mở **Quyết định**, kiểm tra kết quả **Chi đủ** và số tiền 400.000.000 đồng
   từ Decision. Trang không hiện **Chế độ kiểm thử TV4**, **Tải PDF mẫu** hay
   **Duyệt lệnh mẫu**.
3. Đăng nhập lại với `supplier@phuminh.vn` và mở cùng đường dẫn Quyết định.
   Giao diện báo tài khoản thiếu quyền đọc quyết định và không hiện kết quả
   mô phỏng thay thế.

Nhãn **Bản mô phỏng** bên PDF mô tả chữ ký thử nghiệm của Signing dùng
`LOCAL_ED25519`. Tệp PDF và trạng thái phiên ký vẫn được đọc từ Signing.

Các kịch bản dưới đây kiểm tra phần đọc sau khi hoàn thành bước 2, ở 1280 px và
390 px.

```sh
pnpm screenshots --url http://127.0.0.1:5183 --scenario docs/kich-ban/execution-live-default.scenario.json
pnpm screenshots --url http://127.0.0.1:5183 --scenario docs/kich-ban/execution-live-permission.scenario.json
```
