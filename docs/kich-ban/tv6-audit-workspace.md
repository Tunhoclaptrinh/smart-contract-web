# TV6 · Không gian làm việc kiểm toán

Dùng web local và gateway Docker với dữ liệu demo. Tài khoản kiểm toán `auditor@scw.vn`, quản trị hệ thống `sysadmin@scw.vn`, chủ hợp đồng `owner@novaan.vn` và nhà cung cấp `supplier@phuminh.vn` dùng mật khẩu seed của stack. Đăng nhập kiểm toán một lần để có mục audit gần đây. Dùng hồ sơ mốc đã nhập nếu muốn mở luồng ngoại lệ theo mốc.

1. Đăng nhập kiểm toán, mở `/audit/overview`. Mong đợi thấy số mục audit, thông báo cá nhân và tối đa năm hoạt động trong 30 bản ghi gần nhất. Các mục `SYSTEM_WRITE` được lọc ở phần tóm tắt và vẫn tra được trong Nhật ký. Lối tắt Toàn vẹn và Nhật ký mở đúng trang.
2. Mở `/audit/entries`, đổi bộ lọc nguồn và mở chi tiết một dòng. Tổng số mục theo bộ lọc cập nhật, mã truy vết và mã băm đầy đủ nằm trong chi tiết. Với sự kiện nghiệp vụ, dịch vụ phát hiển thị riêng với nguồn lưu chuỗi.
3. Mở `/integrity`. Kiểm số chuỗi hợp lệ, sai lệch và chưa có bản ghi. Mở **Đầu chuỗi và mã băm** để thấy số thứ tự và mã băm. Kiểm tra lại và xác nhận hiển thị theo kết quả mới.
4. Mở `/audit/notifications`. Kiểm thời gian và trạng thái đọc. Khi mã đối tượng dài, rê chuột hoặc focus để xem nội dung đầy đủ.
5. Đăng nhập quản trị hệ thống và mở `/audit/dlq`. Nếu có tin lỗi, kiểm sao chép ID đầy đủ. Chỉ tin đủ điều kiện mới có thể phát lại.
6. Đăng nhập chủ hợp đồng và mở `/exceptions`. Trên stack có API tổng hợp, xem dữ liệu và mở chi tiết theo [kịch bản Ngoại lệ](tv6-exceptions.md). Nếu stack chưa có endpoint mới, màn báo chưa có danh sách và dẫn tới danh sách thực hiện hợp đồng.
7. Đăng nhập nhà cung cấp và mở trực tiếp `/integrity` và `/exceptions`. Mong đợi bị chặn quyền trước khi hiển thị dữ liệu.
8. Kiểm tra 1280 px và 390 px. Thứ tự đọc là số liệu, hoạt động gần đây rồi thao tác. Màn hình di động xếp một cột và không cuộn ngang. Trạng thái chuỗi, nguồn và thời gian vẫn đọc được khi đóng chi tiết.

Chạy `pnpm screenshots --scenario docs/kich-ban/tv6-audit-workspace.scenario.json` cho các bước kiểm toán. Chạy lần lượt kịch bản `tv6-audit-dlq`, `tv6-exceptions` và `tv6-access` cho các vai trò khác. Chạy `pnpm build` và `pnpm test:mobile` để kiểm tràn ngang 390 px bằng fixture, gồm trường hợp mã sự kiện dài.

## Kiểm dịch chuyển bố cục khi mở Tổng quan

1. Build hai phiên bản và chạy preview trên hai cổng với cùng gateway. Đăng nhập `auditor@scw.vn` và mở `/audit/overview` ở 390 px. Mong đợi thấy hai ô thống kê và thẻ Nhật ký gần đây.
2. Làm chậm API tổng quan và nhật ký, rồi tải lại trang. Mong đợi các ô thống kê giữ chỗ cho số đếm và Nhật ký gần đây giữ chỗ cho các dòng đang tải. Thẻ Thao tác kiểm toán giữ vị trí khi trang có đủ năm hoạt động.
3. Chạy ba lượt trên mỗi bản với cùng dữ liệu và cấu hình trình duyệt. Lượt kiểm ngày 09/12 đo CLS `0,249` trước sửa và `0,000` sau sửa ở cả ba cặp đo, với độ trễ bổ sung 450 ms cho hai API. Cả hai bản đo 0 px tràn ngang. Đây là số đo dịch chuyển bố cục từ trình duyệt, dùng để kiểm thay đổi của màn Tổng quan.

Một cặp Lighthouse Mobile trên hai bản preview ghi Performance `41 → 42`, CLS `0,250 → 0,000` và LCP `4,32 → 7,75 giây`. Phần tử LCP chuyển từ mô tả trong Thao tác kiểm toán sang tên bản ghi trong Nhật ký gần đây. Lượng JavaScript truyền tải ở cả hai bản xấp xỉ 704 kB, khoảng 377 kB đến từ bundle Ant Design. Dùng ba cặp đo trực tiếp ở trên để đối chiếu CLS của bản sửa.

## Đo Lighthouse Mobile trên bản build

1. Chạy `pnpm build` rồi mở bản preview bằng `pnpm preview` với gateway Docker. Đăng nhập `auditor@scw.vn` và mở trực tiếp `/audit/overview` bằng phiên vừa đăng nhập. Ở 390 px, mong đợi thấy hai ô thống kê và tối đa năm mục nhật ký từ API thật.
2. Chạy Lighthouse với **Navigation** và **Mobile**, giữ phiên đăng nhập khi đo. Xác nhận ảnh cuối vẫn là Tổng quan và các API xác thực, tổng quan, nhật ký trả HTTP 200. Đo ba lượt với cùng cấu hình và ghi cả ba điểm.
3. Bấm **Xem nhật ký**. Mong đợi mở màn Nhật ký với đầy đủ bộ lọc. Với **Smart Contract Workflow** trong menu Tổng quan, mong đợi mở `/audit/overview?workspace=full` để dùng giao diện đầy đủ.
4. Mở lại Tổng quan bằng `supplier@phuminh.vn`, rồi thử trong một phiên chưa đăng nhập. Mong đợi nhà cung cấp bị chặn quyền và phiên chưa đăng nhập chuyển tới trang đăng nhập.

Ba lượt trên bản build ngày 09/12/2026 đạt **90, 99 và 99 điểm**. LCP trung vị là **0,62 giây**, CLS bằng **0** và lượng JavaScript truyền tải là **29,6 kB**. Kết quả áp dụng cho lần mở trực tiếp trên mobile bằng phiên kiểm toán viên có sẵn. Các thao tác ở các trang nghiệp vụ tiếp tục dùng giao diện đầy đủ.

Để chạy lại riêng các màn TV6 trên PowerShell, đặt biến `$env:MOBILE_ROUTES` như sau trước khi chạy `pnpm test:mobile`.

```powershell
$env:MOBILE_ROUTES = '/integrity,/exceptions,/audit/overview,/audit/entries,/audit/dlq,/audit/notifications'
pnpm.cmd test:mobile
```

| Màn          | 1280 px                                                    | 390 px                                                    |
| ------------ | ---------------------------------------------------------- | --------------------------------------------------------- |
| Tổng quan    | [Tổng quan](anh/tv6-audit-workspace-1280-04-tong-quan.png) | [Tổng quan](anh/tv6-audit-workspace-390-04-tong-quan.png) |
| Nhật ký      | [Nhật ký](anh/tv6-audit-workspace-1280-07-nhat-ky.png)     | [Nhật ký](anh/tv6-audit-workspace-390-07-nhat-ky.png)     |
| Toàn vẹn     | [Toàn vẹn](anh/tv6-audit-workspace-1280-12-toan-ven.png)   | [Toàn vẹn](anh/tv6-audit-workspace-390-12-toan-ven.png)   |
| Thông báo    | [Thông báo](anh/tv6-audit-workspace-1280-15-thong-bao.png) | [Thông báo](anh/tv6-audit-workspace-390-15-thong-bao.png) |
| Hàng đợi lỗi | [Hàng đợi lỗi](anh/tv6-audit-dlq-1280-03-hang-doi-loi.png) | [Hàng đợi lỗi](anh/tv6-audit-dlq-390-03-hang-doi-loi.png) |
| Ngoại lệ     | [Ngoại lệ](anh/tv6-exceptions-1280-04-hang-doi.png)        | [Ngoại lệ](anh/tv6-exceptions-390-04-hang-doi.png)        |
