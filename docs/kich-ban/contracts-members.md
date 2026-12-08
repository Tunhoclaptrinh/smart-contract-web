# Kịch bản: bước "Thành viên & người ký" dễ dùng hơn

Mục đích: bước 3 của màn soạn không còn bắt người dùng đoán: mốc hiện tên ("MS2 · Giao hàng"),
chứng từ chỉ hiện của đúng bên (BR-A06), người đang đăng nhập hiện "Bạn · <tên>", và nút
"Điền mẫu toàn bộ" dựng một đội hợp lệ (BR-A06, BR-A07) để chỉnh tiếp.

Tài khoản: `owner@novaan.vn` (mật khẩu `Passw0rd!`). Dữ liệu: một bản nháp MỚI (bước 1 tạo); bên bán
demo là `u-supplier`. Stack chạy như `docs/kich-ban/README.md`.

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | `/contracts/new`, "Điền mẫu toàn bộ", "Tạo bản nháp", "Lưu các mốc" | Sang bước "Thành viên & người ký"; bảng có `u-owner` với dòng nhỏ "Bạn · Nguyễn Văn An" |
| 1a | Xem phần Thành viên (mặc định "Theo mốc") | Thẻ từng người (tên, bên, vai trò) và danh sách "Ai làm, ai duyệt từng mốc": mỗi mốc ghi người làm → người duyệt, chứng từ nộp; mốc thiếu người viền cam, ghi "Còn thiếu" |
| 1b | Ở mốc thiếu người, mở "+ Chọn người" bên "Thực hiện mốc" | Chỉ hiện người đúng bên (BR-A06) và không duyệt mốc đó (BR-A07); chọn xong mốc thành "Đủ người" |
| 1c | Bấm "Theo người" | Bảng cũ (CodeCash): người chọn ở 1b đã có mốc đó ở cột "Thực hiện mốc" |
| 2 | Mở ô "Thực hiện mốc" | Lựa chọn là "MS1 · Ký hợp đồng", "MS2 · Giao hàng"…; ô trống ghi "Chọn mốc" |
| 3 | Mở ô "Chứng từ nộp" của `u-owner` (bên mua) | Chỉ có chứng từ bên mua (hợp đồng đã ký, nghiệm thu…), không có hoá đơn, giao hàng |
| 4 | Bấm "Điền mẫu toàn bộ" ở mục Thành viên | `u-owner` làm MS1, MS3 và duyệt MS2; `u-supplier` làm MS2, MS4, nộp giao hàng, hoá đơn, bảo hành; người ký 1 "Bạn · Nguyễn Văn An", 2 `u-supplier` |
| 5 | "Lưu thành viên & người ký" | "Đã lưu"; không còn lỗi "Mốc này chưa có người thực hiện (BR-A06)" |
| 6 | "Xem và gửi rà soát", rồi "Gửi bên bán rà soát" | Gửi được: trạng thái "Đang rà soát" |

Đường lỗi: ở bước 4 xoá `u-supplier` rồi lưu: báo "Mốc này chưa có người thực hiện (BR-A06)" ở MS2,
MS4. Cho `u-owner` duyệt cả MS1 (mốc mình làm): ô MS1 bị mờ không chọn được; nếu gửi thẳng API thì
422 `SOD_CONFLICT` (BR-A07).

Tự động: `pnpm screenshots --scenario docs/kich-ban/contracts-members.scenario.json`. Ảnh:
`docs/kich-ban/anh/contracts-members-*.png`.
