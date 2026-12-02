# Kịch bản: số hoá mốc và chọn bộ luật (`/contracts/:id/digitize`)

Mục đích: màn số hoá như CodeCash (`DigitizeReviewPage`): bảng mốc đối chiếu điều khoản, sửa mốc
bằng tay (BR-A03, BR-A04) và chọn bộ luật áp dụng (`ruleSetId`). Bản BTL không có trích xuất văn
bản; mốc dựng từ quy trình mẫu của loại hợp đồng.

Tài khoản: `owner@novaan.vn` (bên mua, có `contracts:digitize`), `supplier@phuminh.vn` (bên bán),
mật khẩu `Passw0rd!`. Dữ liệu: một bản nháp MỚI (bước 1 tạo). Stack chạy như
`docs/kich-ban/README.md`.

## Đường chính (bên mua)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Vào `/contracts/new`, bấm "Điền mẫu toàn bộ", "Tạo bản nháp", "Lưu các mốc", rồi "Xem và gửi rà soát" | Mở trang hợp đồng mới, trạng thái "Bản nháp"; đầu trang có nút "Số hoá mốc" |
| 2 | Bấm "Số hoá mốc" | Breadcrumb "Hợp đồng / <mã> / Số hoá mốc"; tiêu đề "Bản số hoá: 4 mốc thanh toán"; bảng cột Mốc (MS1…), Giá trị (VND) kèm %, Hạn, Chứng từ bắt buộc, Phê duyệt, Phạt chậm, Nguồn ("Theo quy trình mẫu"); hai ô "Người phê duyệt theo hợp đồng" và "Tổng các mốc · Khớp giá trị hợp đồng" |
| 3 | Mở "Điều khoản theo mẫu quy trình (minh hoạ)", bấm dòng MS2 | Bốn điều khoản (giá trị, phạt chậm, giao hàng, phê duyệt) với giá trị tô nền; điều khoản giao hàng được viền xanh |
| 4 | Bấm "Chỉnh sửa mốc", đổi tỷ lệ MS1 từ 20 thành 25 | Bảng thành ô nhập; dòng tổng báo "Tổng phải đúng 100,00%"; thẻ tổng đổi màu cảnh báo |
| 5 | Bấm "Lưu chỉnh sửa" khi tổng 105% | Báo lỗi của service (BR-A03), bảng vẫn mở để sửa |
| 6 | Trả MS1 về 20, đổi MS4 sang 10, bấm "Lưu chỉnh sửa" | "Đã lưu bản số hoá đã chỉnh."; bảng về chế độ xem; mốc đã sửa có nhãn "Đã chỉnh tay"; ô thông báo đổi sang "Có mốc đã chỉnh tay…" |
| 7 | Ở "Bộ luật áp dụng": xem bộ luật hiện tại | "Hàng hoá tiêu chuẩn" · `R_GOODS_STD` · "Phiên bản 1.0.0" |
| 8 | Mở ô "Chọn bộ luật" | Chỉ có bộ luật của mẫu cùng loại "Cung cấp hàng hoá"; không có bộ luật dịch vụ, phần mềm, bảo trì |
| 9 | Bấm "Sang trang rà soát" | Về trang hợp đồng; thẻ "Điều khoản" có dòng "Bộ luật" như bước 7 |

## Đường bị chặn

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 10 | Ở `/contracts`, tab "Đang rà soát", mở một hợp đồng đã gửi rà soát rồi bấm "Số hoá mốc" | Không còn "Chỉnh sửa mốc" và ô chọn bộ luật; chân trang ghi "Hợp đồng đã gửi rà soát: mốc và bộ luật đã khoá." |
| 11 | Đăng nhập `supplier@phuminh.vn`, mở `/contracts/<mã>/digitize` | Trang "Bạn không có quyền mở màn này" (bên bán không có `contracts:digitize`); ở trang hợp đồng không có nút "Số hoá mốc" |
| 12 | Đăng nhập `controller@novaan.vn` (không thuộc hợp đồng), mở `/contracts/<mã>` | "Không tìm thấy hợp đồng này…" (BR-A01) |

## Tự động

```bash
pnpm screenshots --scenario docs/kich-ban/contracts-digitize.scenario.json
pnpm build && pnpm test:mobile   # /contracts/c-1/digitize ở 390 px
```

Ảnh: `docs/kich-ban/anh/contracts-digitize-*.png`, `docs/bao-cao/anh-giao-dien/contract-digitize-390.png`.
