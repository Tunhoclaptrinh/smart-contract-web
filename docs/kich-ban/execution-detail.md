# Chi tiết hợp đồng thực hiện

Dùng tài khoản demo `owner@novaan.vn` với mật khẩu demo `Passw0rd!` trên stack local. Dữ liệu đọc là hợp đồng thực hiện `CT0104` có trong stack demo. Để kiểm gói đã ký, chạy `node scripts/e2e.mjs` trong `btl-backend` và lấy mã hợp đồng mới ở bước 2.

1. Vào `/execution/contracts`, mở `CT0104`. Trang chi tiết hiện tên hai bên, giá trị theo đồng và các mốc theo thứ tự.
2. Bấm mở một mốc. Thẻ hiện hạn, trạng thái, điều kiện và đường dẫn thao tác. Gõ số thứ tự tương ứng vào ô Tìm mốc. Danh sách lọc theo mã hoặc tên, rồi phục hồi khi xoá tìm kiếm.
3. Chọn tab Lịch sử và đổi mốc. Vòng đời hợp đồng hiện cùng sự kiện đã ghi của mốc được chọn.
4. Chọn tab Hợp đồng thông minh. Với hợp đồng vừa ký, thẻ hiển thị bộ luật, thời điểm niêm phong và SHA-256. Với dữ liệu demo cũ, hiện thông báo về gói đã ký.
5. Mở trực tiếp `/execution/contracts/khong-ton-tai`. Màn hiển thị trạng thái không tìm thấy.
6. Lặp các bước ở 1280 px và 390 px. Bảng dài cuộn trong vùng bảng, trang giữ nguyên chiều rộng.

Chạy phần đọc tự động bằng `pnpm screenshots --scenario docs/kich-ban/execution-detail.scenario.json`.

## Đo bảng mốc bằng React Profiler

Chrome ở 1280×800, bản Vite dev, cùng một phản hồi đo gồm 405 mốc. Giữ nguyên cột và vùng cuộn,
chỉ bật hoặc tắt thuộc tính `virtual` trên bảng Ant Design. Ghi React Profiler từ mục
`execution-milestones:mount` trong `performance.getEntriesByType("measure")`.

| Cấu hình | Dòng thực sự dựng trong DOM | Thời gian mount của Profiler |
| --- | ---: | ---: |
| Tắt ảo hoá | 405 | 488,5 ms |
| Bật ảo hoá | 8 | 61,0 ms |

Số đo trên bộ dữ liệu mô phỏng, một lần chạy mỗi cấu hình. Ảnh bảng thử có trong
`anh/execution-profiler-1280-04-bang-405-moc.png`.
