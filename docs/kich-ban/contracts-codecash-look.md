# Kịch bản: giao diện CodeCash cho danh sách, soạn và duyệt hợp đồng

Mục đích: ba màn hợp đồng trông như bản CodeCash cũ (ô đếm, văn bản xem trước cạnh form, thẻ tổng
quan và dòng thời gian mốc), tiền hiện đủ đồng, trang chi tiết hiện tên hai bên và bộ luật.

Tài khoản: `owner@novaan.vn` (bên mua, Chủ hợp đồng) và `supplier@phuminh.vn` (bên bán), mật khẩu
`Passw0rd!`. Dữ liệu: không cần sẵn; bước 3 tạo một hợp đồng MỚI. Stack chạy như
`docs/kich-ban/README.md`.

## Đường chính (bên mua)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Đăng nhập `owner@novaan.vn`, vào `/contracts` | Hàng ô đếm: Đến lượt tôi, Bản nháp, Đang rà soát, Cần sửa, Đã thống nhất, Có hiệu lực. Cột "Bên kia" hiện `S015 · Phú Minh Technology JSC`; cột "Giá trị (VND)" hiện đủ đồng (`1.000.000.000 ₫`), không "1 tỷ"; cột "Đang chờ" có "Bạn: …" ở hợp đồng tới lượt mình |
| 2 | Bấm ô "Bản nháp" | Tab "Bản nháp" sáng, bảng chỉ còn bản nháp; bấm lại ô đó thì về "Tất cả" |
| 3 | Bấm "Soạn hợp đồng" | Hai cột: trái là "Văn bản hợp đồng" (Cộng hoà xã hội chủ nghĩa Việt Nam…, ô trống hiện "……"), phải là form "Thông tin hợp đồng" |
| 4 | Bấm "Điền mẫu toàn bộ" | Các ô trống được điền (giá trị 1.000.000.000, sáu tháng từ mai, phạt 0,10%, trần 8%); ô đã gõ giữ nguyên; văn bản bên trái hiện "1.000.000.000 đồng" và tên nhà cung cấp |
| 5 | Sửa "Trần phạt" thành `9.00`, bấm "Tạo bản nháp" | Báo lỗi ngay dưới ô: trần luật định 8% (BR-A05); không tạo hợp đồng |
| 6 | Sửa lại `8.00`, bấm "Tạo bản nháp" | Thông báo "Đã tạo bản nháp …"; sang bước "Mốc thanh toán"; dưới bảng có hai thẻ "Người phê duyệt theo hợp đồng" và "Tổng các mốc · Khớp giá trị hợp đồng" |
| 7 | Đổi tỷ lệ mốc 1 (ví dụ 20 thành 25) | Dòng tổng báo "Tổng phải đúng 100,00%"; thẻ tổng đổi sang màu cảnh báo. Trả lại 20 rồi bấm "Lưu các mốc" |
| 8 | Ở bước "Thành viên & người ký" bấm "Xem và gửi rà soát" | Mở trang chi tiết: tiêu đề "Mã · Tên", dòng "Bên mua Nova An Business JSC · Bên bán …"; thẻ "Tổng quan thanh toán" (giá trị đủ đồng, số mốc, bên đã xác nhận 0/2), thẻ "Điều khoản" có dòng "Bộ luật R_GOODS_STD · 1.0.0"; các mốc dạng dòng thời gian; khung "Trao đổi" bên phải |
| 9 | Bấm tab "Văn bản hợp đồng" rồi "Người tham gia" | Văn bản đầy đủ theo điều khoản đã lưu (có mã hợp đồng); danh sách thành viên và người ký |

## Đường bị chặn quyền (bên bán)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 10 | Đăng nhập `supplier@phuminh.vn`, vào `/contracts` | Có ô đếm; không có nút "Soạn hợp đồng"; chỉ thấy hợp đồng đã gửi rà soát (BR-A01) |
| 11 | Gõ thẳng `/contracts/new` | Trang "Bạn không có quyền mở màn này", không lỗi trắng |
| 12 | Mở hợp đồng bên mua mới tạo ở bước 6 (chưa gửi rà soát), `/contracts/<mã>` | "Không tìm thấy hợp đồng này, hoặc bạn không thuộc hợp đồng." (BR-A01), không lộ là bị cấm |

## Ở 390 px

Lặp bước 1, 3 và 8 ở cỡ điện thoại: danh sách thành thẻ; ở màn soạn form lên trước, văn bản xem
trước nằm dưới; trang chi tiết xếp một cột, khung trao đổi xuống cuối. Không trang nào tràn ngang.

## Tự động

```bash
pnpm screenshots --scenario docs/kich-ban/contracts-codecash-look.scenario.json
pnpm screenshots --scenario docs/kich-ban/contracts-codecash-look-supplier.scenario.json
pnpm build && pnpm test:mobile   # /contracts, /contracts/new, /contracts/c-1 ở 390 px
```

Ảnh: `docs/kich-ban/anh/contracts-codecash-look-*.png` (1280 và 390 px, mỗi bước chụp một ảnh),
`docs/bao-cao/anh-giao-dien/contract-new-390.png`, `contract-review-390.png`.
