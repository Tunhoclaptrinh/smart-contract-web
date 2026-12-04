# Ngoại lệ TV6

Dùng stack Docker có endpoint `GET /api/v1/exceptions` của Execution. Bật `EXECUTION_EXCEPTION_DEMO=true` trên stack thử riêng để có hợp đồng `TV4-EXCEPTION-DEMO`. Dùng `owner@novaan.vn` có quyền `exceptions:read` để đề xuất vô hiệu chứng từ `BIEN-BAN-MAU-2` với lý do `TV6 kiểm hiển thị đề xuất ngoại lệ`. Giữ mốc 1 chưa có đề xuất. Đường thử bị chặn dùng `supplier@phuminh.vn`. [Execution #11](https://github.com/Tunhoclaptrinh/smart-contract-services-execution/pull/11)

1. Mở `/exceptions` bằng chủ hợp đồng. Mong đợi danh sách có thông tin hợp đồng, mốc, lý do, chứng từ, đề xuất và giá trị nguyên đồng. Tab Tất cả hiển thị hai mốc demo trong phạm vi của tài khoản.
2. Bấm **Chờ xử lý (1)**. Mong đợi chỉ có mốc 2 và lý do đề xuất đã nhập. Số trên các tab lấy từ `facets.state`, còn phân trang lấy `total` của kết quả đang lọc. Nếu mốc có nhiều đề xuất, mở **Đề xuất trước đó** để xem lịch sử.
3. Bấm **Mở truy vết và xử lý**. Mong đợi mở chi tiết mốc 2 và khu vực Ngoại lệ. Từ đây, giao diện chi tiết áp dụng quyền thao tác của tài khoản.
4. Quay lại `/exceptions` và tìm `khong-co-ho-so-nay`. Mong đợi trạng thái rỗng. Xóa từ khóa để thấy lại danh sách. Nếu có trên 20 kết quả, đổi sang trang 2, rồi đổi tab hoặc từ khóa để kiểm trang về 1.
5. Đăng nhập nhà cung cấp và mở trực tiếp `/exceptions`. Mong đợi màn từ chối quyền. Gọi API bằng JWT của nhà cung cấp cũng trả HTTP 403.

Chạy `pnpm screenshots --scenario docs/kich-ban/tv6-exceptions.scenario.json` để kiểm bảng và các thao tác, rồi chạy `pnpm screenshots --scenario docs/kich-ban/tv6-access.scenario.json` để kiểm luồng bị chặn. Trỏ `--url` đến web dùng gateway của stack thử.

Ảnh bảng [1280 px](anh/tv6-exceptions-1280-05-du-lieu.png) · [390 px](anh/tv6-exceptions-390-05-du-lieu.png). Ảnh lọc Chờ xử lý [1280 px](anh/tv6-exceptions-1280-10-cho-xu-ly.png) · [390 px](anh/tv6-exceptions-390-10-cho-xu-ly.png).
