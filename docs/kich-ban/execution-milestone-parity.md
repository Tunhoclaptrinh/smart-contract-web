# Đối chiếu thẻ mốc thực hiện hợp đồng

Dùng tài khoản demo `supplier@phuminh.vn` và hợp đồng `CT0104` trên stack BTL có dữ liệu Execution mẫu. Mở `/contracts/CT0104` trên CodeCash để đối chiếu cùng dữ liệu.

1. Mở `/execution/contracts/CT0104` trong BTL. Cả ba thẻ mốc mở sẵn. Mốc 2 hiển thị hạn, xác nhận hoàn thành dịch vụ, hóa đơn và tiến độ phê duyệt.
2. Bấm dòng **Tiếp theo** ở mốc 2. Hộp thông tin hiện bên Phú Minh và các chứng từ còn chờ, kèm liên kết **Mở màn xử lý**.
3. Bấm **Nộp chứng từ** ở mốc 2. Trang mở đúng mốc của nhà cung cấp. Mốc 3 giao biên bản nghiệm thu cho bên mua nên thẻ của nhà cung cấp hiển thị thông tin chứng từ và nút truy vết.
4. Quay lại chi tiết hợp đồng. Với tài khoản nhà cung cấp, mốc 3 chỉ hiển thị mô tả chứng từ bên mua cần nộp và nút truy vết.

Chạy tự động bằng `pnpm screenshots --scenario docs/kich-ban/execution-milestone-parity.scenario.json`.

| Chiều rộng | CodeCash | BTL |
| --- | --- | --- |
| 1280 px | [CT0104](anh/execution-milestone-parity/codecash-1280.png) | [CT0104](anh/execution-milestone-parity/btl-1280.png) |
| 390 px | [CT0104](anh/execution-milestone-parity/codecash-390.png) | [CT0104](anh/execution-milestone-parity/btl-390.png) |
