# Kịch bản: Luồng ký số & xác minh (`/contracts/:id/sign-positions`, `/signing`, `/signing/:stepNo`, `/verify/:id?`, `/public/verify`, `/device`)

Mục đích: kiểm tra 5 màn ký chép từ CodeCash (`SignaturePositionsPage`, `SigningFlowPage`, `SigningMethodPage`, `SignatureVerificationPage`, `DevicePage`) cùng trang tra cứu công khai (`/public/verify`) kết nối API thật của `btl-backend-signing` và `btl-backend-contract`.

Tài khoản: `owner@novaan.vn` (bên mua, có `contracts:signature-slots`, `signing:sign`, `signing:verify`), `supplier@phuminh.vn` (bên cung cấp, có `signing:sign`, `signing:verify`), mật khẩu `Passw0rd!`. Stack chạy như `docs/kich-ban/README.md`.

## 1. Cấu hình vị trí ký (`/contracts/:id/sign-positions`)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Vào `/contracts/<id>/sign-positions` với hợp đồng trạng thái `AGREED` | Breadcrumb "Hợp đồng / Cấu hình vị trí ký", `WizardStepper` ở bước "Vị trí ký", danh sách ô ký đủ các bước |
| 2 | Bấm "Điền vị trí ký mẫu" rồi bấm nút mũi tên/chọn kiểu hiển thị "Kèm chức danh" | Tất cả ô ký chuyển sang trạng thái "Đã gán", nút "Xem trước và xác nhận" bật sáng |
| 3 | Bấm "Xem trước và xác nhận" | Mở modal "Xem trước văn bản sau khi ký" có chữ ký mẫu và con dấu đúng Nghị định 30/2020/NĐ-CP |
| 4 | Bấm "Lưu vị trí ký và tiếp tục" | Nếu chưa có tệp PDF, gọi `POST /signing-sessions/contracts/:id/document` tạo PDF rồi gọi `PUT /documents/:docId/signature-positions` với toạ độ chuẩn hoá `0..1`, điều hướng sang `/contracts/<id>/signing` |
| 5 | Mở lại `/contracts/<id>/sign-positions` khi tài liệu đã khoá (`SIGNING`) | Hiện cảnh báo `DOCUMENT_FROZEN`, nút "Xem trước và xác nhận" bị khoá |

## 2. Trình tự ký (`/contracts/:id/signing`)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 6 | Mở `/contracts/<id>/signing` khi hợp đồng đang `AGREED` | Hiện giá trị nguyên đồng qua `<Money>`, tên nhà cung cấp, thứ tự người ký và nút "Khởi tạo phiên ký" (`POST /signing-sessions`) |
| 7 | Bấm "Khởi tạo phiên ký" | Phiên chuyển `IN_PROGRESS`, bước 1 hiện nhãn "Đến lượt bạn" và nút "Ký ngay"; nút "Hủy yêu cầu ký" tắt kèm chú thích "chưa khả dụng" (API chưa có endpoint huỷ) |
| 8 | Khi trạng thái phiên là `CHANGES_REQUIRED` | Hiện cảnh báo `SIGNING_CHANGES_REQUIRED` và nút tạo lại PDF + gọi `POST /signing-sessions/:id/correct` |
| 9 | Khi đủ tất cả bước `SIGNED` | `WizardStepper` sáng bước "Có hiệu lực", hiện nút "Xem kết quả kiểm tra chữ ký" sang `/verify/<id>` |

## 3. Chọn phương thức và ký bước (`/contracts/:id/signing/:stepNo`)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 10 | Mở `/contracts/<id>/signing/1` | Cột trái xem trước văn bản hợp đồng (`ContractPreviewPane` + tải tệp qua `GET /documents/:docId/content`), cột phải chọn `USB token` / `VNPT SmartCA` / `Viettel MySign` (ẩn `Ảnh chữ ký` khi bắt buộc chữ ký số), kèm `SignaturePlacementPreview` và `SigningSubject` (SHA-256 + bộ luật) |
| 11 | Chọn `USB token` → "Ký hợp đồng" | Gọi `POST /signing-sessions/:id/steps/1/sign` kèm header `Idempotency-Key` và `documentSha256`, hoàn tất bước 1 và chuyển về `/contracts/<id>/signing` (hoặc `/verify/<id>` nếu là bước cuối) |
| 12 | Khi API trả HTTP `202 PENDING_PROVIDER` | Hiện khối `RemoteWaiting`, poll `GET /signing-sessions/:id/steps/:n/challenge`, hiện mã xác nhận và cho phép xác nhận mã (`POST .../challenge`), nút "Huỷ yêu cầu" tắt kèm tooltip chưa khả dụng |
| 13 | Với bước `stepNo >= 2`, bấm "Từ chối" và nhập lý do | Gọi `POST /signing-sessions/:id/steps/:n/reject`, đưa phiên sang `CHANGES_REQUIRED` và quay lại trình tự ký |

## 4. Kiểm tra chữ ký (`/verify/:contractId?`) và tra cứu khách (`/public/verify`)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 14 | Mở `/verify` | Tự điều hướng tới phiên ký đã hoàn tất đầu tiên từ `GET /signing-sessions` |
| 15 | Xem kết quả xác minh của một hợp đồng | Hiển thị banner "Hợp đồng đã đủ chữ ký...", thẻ từng chữ ký (`VALID` / `UNVERIFIED` / `INVALID`), `TechnicalDetails` (mã khoá, đối tượng ký) |
| 16 | Bấm "Xuất bằng chứng ký" | Tải tệp `signatures-<contractId>.json` chứa toàn bộ bước ký, SHA-256 và bằng chứng từ `POST /verifications` |
| 17 | Thả một tệp PDF vào mục "Kiểm tra một tệp bất kỳ" | Tính SHA-256 trong trình duyệt bằng Web Crypto API và gọi `GET /public/verify?hash=...`; báo kết quả không phải PDF với tệp sai định dạng |
| 18 | Đăng xuất, mở `/public/verify` | Khách không cần đăng nhập nhập mã băm SHA-256 64 ký tự hex hoặc thả PDF để gọi `GET /api/v1/public/verify?hash=...` |

## 5. Thiết bị ký (`/device`)

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 19 | Mở `/device` | Hiển thị thông báo sạch "Thiết bị ký từ xa chưa khả dụng" (gateway hiện tại xác nhận thách thức trực tiếp trong bước ký, không mở `/signing/device-session`) và nút quay về trang chính |

## Tự động

```bash
pnpm test src/features/signing
pnpm screenshots --scenario docs/kich-ban/signing-positions.scenario.json
pnpm screenshots --scenario docs/kich-ban/signing-verify.scenario.json
```
