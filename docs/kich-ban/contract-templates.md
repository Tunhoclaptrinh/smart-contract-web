# Kịch bản: quản trị mẫu hợp đồng (`/platform/contract-templates`)

Mục đích: quản trị hệ thống xem, thêm, sửa, ngừng các mẫu hợp đồng (thứ tự ký, điều khoản mặc
định, bộ luật) như màn CodeCash `admin-contract-templates` và `admin-template-editor`. Hợp đồng soạn
từ mẫu chụp lại mẫu lúc tạo, nên sửa mẫu không đổi hợp đồng đã có.

Tài khoản: `sysadmin@scw.vn` (quản trị hệ thống), `owner@novaan.vn` (chủ hợp đồng, chỉ xem),
`supplier@phuminh.vn` (bên bán, không có quyền), mật khẩu `Passw0rd!`. Dữ liệu: 4 mẫu nạp sẵn của
service contract. Stack chạy như `docs/kich-ban/README.md`.

## Đường chính (quản trị hệ thống)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Đăng nhập `sysadmin@scw.vn`, menu "Quản trị hệ thống" → "Mẫu hợp đồng" | Breadcrumb "Quản trị hệ thống / Mẫu hợp đồng"; bảng 4 mẫu BUYER_FIRST, SINGLE_SIGNER, SUPPLIER_FIRST, THREE_PARTY; cột Mã, Tên, Mô tả, Loại hợp đồng, Chính sách duyệt, Giá trị mặc định (1.000.000.000 ₫), Phạt chậm, Thứ tự vai trò ký ("1. Chủ hợp đồng → 2. Nhà cung cấp"), Bộ luật, Hoạt động; bảng cuộn ngang |
| 2 | Gõ "ba người" vào ô tìm | Chỉ còn THREE_PARTY |
| 3 | Bấm "Thêm mới" | Cửa sổ "Thêm mẫu hợp đồng", điền sẵn giá trị 1.000.000.000, ân hạn 5, phạt 0,10, trần 8,00, thứ tự ký Chủ hợp đồng → Nhà cung cấp |
| 4 | Mã `SERVICE_DUAL`, tên "Dịch vụ hai cấp duyệt", loại "Dịch vụ", chính sách "Hai cấp duyệt"; thêm người ký "Phê duyệt tài chính", bấm mũi tên đưa lên đầu; bấm "Lưu lại" | "Đã lưu mẫu hợp đồng."; dòng mới có bộ luật "Dịch vụ tiêu chuẩn · 1.0.0" và thứ tự ký mới |
| 5 | "Thêm mới" lần nữa với mã `SERVICE_DUAL` | Cửa sổ giữ nguyên, báo mã đã dùng (409 `TEMPLATE_CODE_TAKEN`) |
| 6 | Sửa SERVICE_DUAL: trần phạt `9`, "Lưu lại" | Báo vượt trần luật định 8% (BR-A05); cửa sổ giữ nguyên |
| 7 | Trần phạt `6`, tắt "Hoạt động", "Lưu lại" | Lưu được; dòng có nhãn "Ngừng dùng"; ô "Mã" không sửa được |
| 8 | Đăng nhập `owner@novaan.vn`, mở `/contracts/new` | Ô "Mẫu hợp đồng" không còn SERVICE_DUAL (đã ngừng); 4 mẫu cũ vẫn có |

## Đường bị chặn

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 9 | `owner@novaan.vn` mở `/platform/contract-templates` | Xem được bảng; không có "Thêm mới", không có nút sửa; không thấy mẫu đã ngừng |
| 10 | `supplier@phuminh.vn` mở `/platform/contract-templates` | "Bạn không có quyền mở màn này" |

## Tự động

```bash
pnpm screenshots --scenario docs/kich-ban/contract-templates.scenario.json
pnpm screenshots --scenario docs/kich-ban/contract-templates-supplier.scenario.json
pnpm build && pnpm test:mobile   # /platform/contract-templates ở 390 px
```

Kịch bản tự động chỉ mở cửa sổ thêm mới rồi lưu lại một mẫu có sẵn, để chạy lại nhiều lần không bị
trùng mã. Ảnh: `docs/kich-ban/anh/contract-templates-*.png`,
`docs/bao-cao/anh-giao-dien/contract-templates-390.png`.
