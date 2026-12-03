# Tải CSV nhật ký kiểm toán

Dùng stack Docker local có audit triển khai `GET /audit-entries/export`. Cần ít nhất một lượt đăng nhập demo để có mục `identity`. Hai tài khoản dùng thử là `auditor@scw.vn` và `controller@novaan.vn`.

1. Đăng nhập `auditor@scw.vn`, mở `/audit/entries`. Mong đợi xem được bảng nhật ký và nút **Tải CSV** đang bật.
2. Chọn nguồn `identity` rồi bấm **Tải CSV**. Mong đợi trình duyệt tải `audit-entries.csv` và trang báo đã bắt đầu tải. Mở tệp, kiểm tra header có `source`, `eventSource`, `seq`, `hash`, `prevHash` và mọi dòng có `source=identity`.
3. Đăng nhập `controller@novaan.vn`, mở lại `/audit/entries`. Mong đợi vẫn đọc được nhật ký trong tổ chức và nút **Tải CSV** bị vô hiệu. Nếu gọi API trực tiếp bằng token này, gateway trả HTTP 403.

Nút sử dụng cùng bộ lọc nguồn với bảng. CSV xuất toàn bộ mục khớp trong giới hạn của API. Khi API trả 413, trang yêu cầu chọn nguồn hẹp hơn.

Lượt thử Docker ngày 03/12 dùng Chrome ở 1280 px và 390 px. Tệp tải thật có 223 mục, tất cả thuộc nguồn `identity`. Ca kiểm soát viên thấy nút bị vô hiệu ở cả hai kích thước.

Bộ kiểm 390 px ghi 0 px tràn ngang ở `/audit/entries` và `/dashboard`. Chú thích ô Tổng quan được phép xuống dòng ở màn hẹp.

```powershell
pnpm screenshots --scenario docs/kich-ban/tv6-audit-csv.scenario.json
pnpm screenshots --scenario docs/kich-ban/tv6-audit-csv-denied.scenario.json
pnpm build
pnpm test:mobile
```

- [Nhật ký sau khi tải CSV 1280 px](anh/tv6-audit-csv-1280-07-da-tai.png) · [390 px](anh/tv6-audit-csv-390-07-da-tai.png)
- [Quyền xuất bị chặn 1280 px](anh/tv6-audit-csv-denied-1280-03-bi-chan.png) · [390 px](anh/tv6-audit-csv-denied-390-03-bi-chan.png)
