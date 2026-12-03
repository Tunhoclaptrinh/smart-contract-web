# Kịch bản: số hoá mốc và chọn bộ luật (`/contracts/:id/digitize`)

Mục đích: màn số hoá chép nguyên CodeCash (`DigitizeReviewPage`, `MilestoneEditor`,
`ContractRulesPanel`, CSS module): bảng mốc đối chiếu điều khoản, sửa mốc bằng tay (BR-A03, BR-A04),
chọn bộ luật (`ruleSetId`, phần thêm của BTL) và panel luật riêng của hợp đồng. Bản BTL không có
trích xuất văn bản (OCR bị loại); mốc dựng từ quy trình mẫu của loại hợp đồng; luật riêng chưa có
API nên nút lưu bị khoá kèm lý do.

Tài khoản: `owner@novaan.vn` (bên mua, có `contracts:digitize`), `supplier@phuminh.vn` (bên bán),
mật khẩu `Passw0rd!`. Dữ liệu: một bản nháp MỚI (bước 1 tạo). Stack chạy như
`docs/kich-ban/README.md`.

## Đường chính (bên mua)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Vào `/contracts/new`, bấm "Điền mẫu toàn bộ", "Tạo bản nháp", "Lưu các mốc", rồi "Xem và gửi rà soát" | Mở trang hợp đồng mới, trạng thái "Bản nháp"; đầu trang có nút "Số hoá mốc" |
| 2 | Bấm "Số hoá mốc" | Breadcrumb "<mã> / Số hóa và rà soát điều khoản"; tiêu đề "Bản số hóa: 4 mốc thanh toán"; ô thông báo "Mốc được dựng từ quy trình mẫu…"; bảng cột Mốc (MS1…), Giá trị (đủ đồng) kèm %, Hạn, Chứng từ bắt buộc, Phê duyệt, Phạt chậm, Nguồn ("Theo quy trình mẫu"); hai ô "Người phê duyệt theo hợp đồng" và "Tổng các mốc · Khớp giá trị hợp đồng" |
| 3 | Mở "Điều khoản theo mẫu quy trình (minh họa)", bấm dòng MS2 | Bốn điều khoản (giá trị, phạt chậm, giao hàng, phê duyệt) với giá trị tô nền; điều khoản của dòng được tô |
| 4 | Bấm "Chỉnh sửa mốc", đổi tỷ lệ MS1 từ 20 thành 25 | Bảng thành ô nhập; nhãn "Tổng tỷ lệ: 105.00% (phải đúng 100%)" đỏ; nút "Lưu chỉnh sửa" bị khoá |
| 5 | Trả MS1 về 20 | Nhãn tổng xanh "100.00%"; nút lưu mở lại |
| 6 | Trả MS1 về 20, đổi MS4 sang 10, bấm "Lưu chỉnh sửa" | "Đã lưu bản số hoá đã chỉnh."; bảng về chế độ xem; mốc đã sửa có nhãn "Đã chỉnh tay"; ô thông báo đổi sang "Bên mua đã chỉnh tay bản số hoá…" |
| 7 | Ở "Bộ luật chấm mốc": xem bộ luật hiện tại; dưới đó "Luật riêng của hợp đồng" | "Hàng hoá tiêu chuẩn" · "Phiên bản 1.0.0"; luật riêng: "Hợp đồng dùng nguyên luật chung."; "Thêm hoặc sửa luật riêng" mở bảng nhưng "Lưu luật riêng" bị khoá kèm lý do |
| 8 | Mở ô "Chọn bộ luật" | Chỉ có bộ luật của mẫu cùng loại "Cung cấp hàng hoá"; không có bộ luật dịch vụ, phần mềm, bảo trì |
| 9 | Bấm "Xác nhận bản số hoá và quay lại hợp đồng" | Về trang hợp đồng |

## Đường bị chặn

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 10 | Ở `/contracts`, tab "Đang rà soát", mở một hợp đồng đã gửi rà soát rồi bấm "Số hoá mốc" | Không còn "Chỉnh sửa mốc" và ô chọn bộ luật; chân trang ghi "Đã gửi rà soát: bản số hoá bị khoá."; nút "Về trang hợp đồng" |
| 11 | Đăng nhập `supplier@phuminh.vn`, mở `/contracts/<mã>/digitize` | Trang "Bạn không có quyền mở màn này" (bên bán không có `contracts:digitize`); ở trang hợp đồng không có nút "Số hoá mốc" |
| 12 | Đăng nhập `controller@novaan.vn` (không thuộc hợp đồng), mở `/contracts/<mã>` | "Không tìm thấy hợp đồng này…" (BR-A01) |

## Tự động

```bash
pnpm screenshots --scenario docs/kich-ban/contracts-digitize.scenario.json
pnpm build && pnpm test:mobile   # /contracts/c-1/digitize ở 390 px
```

Ảnh: `docs/kich-ban/anh/contracts-digitize-*.png`, `docs/bao-cao/anh-giao-dien/contract-digitize-390.png`.
