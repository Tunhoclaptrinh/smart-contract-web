# Duyệt chi (TV5)

Màn `/approvals/:contractId?/:milestoneNo?`, chép từ `PaymentApprovalPage` của CodeCash, gọi `GET` và `POST /payment-orders`. Quyền vào màn: `payments:transfer` (chỉ `FINANCE_APPROVER`).

## Trạng thái backend khi viết kịch bản

| Phần | Trạng thái |
| --- | --- |
| `GET /payment-orders`, `GET /payment-orders/{id}`, `POST /payment-orders` | Payment có route (đã build lại container `payment`). Cần `payments:transfer` |
| execution (`/executions`, `/milestones`) | Chưa có route. Màn không dựng mã mốc, nên không tra được lệnh theo mốc |
| Mã mốc cho `POST /payment-orders` | **Chưa xác minh được.** Payment ghi execution dùng `<hợp đồng>:<số mốc>`, web và dữ liệu mẫu dùng `MS0412`, execution chưa có mã để đối chiếu. Nút "Lập lệnh chi" bị **khoá** (`MILESTONE_ID_VERIFIED = false`) |
| Phê duyệt, từ chối, yêu cầu bổ sung, tiến độ vai trò | Chưa có API: giao diện giữ nguyên, nút bị khoá |
| Gửi lại ngân hàng, hạn thanh toán, lãi chậm trả | Chưa có API: giao diện giữ nguyên, ghi "Chưa hỗ trợ" |
| `GET /permissions/effective` | **Không có trên stack** (identity `main` chưa có endpoint): giao diện không nhận quyền nào, nên mọi màn có quyền hiện "bị chặn" cho **mọi** vai trò |
| Tài khoản `FINANCE_APPROVER` trong dữ liệu demo | **Không có** (chỉ owner, controller, supplier, admin, sysadmin, auditor) |

Vì không có tài khoản tài chính, các bước 1–7 được kiểm bằng test tự động với MSW (`PaymentApprovalPage.test.tsx`, `PaymentApprovalCreate.test.tsx`, `EvidenceViewer.test.tsx`) và ảnh `test:mobile` (dữ liệu stub), **chưa chụp, chưa xác nhận trên stack thật**. Bước 8–10 (bị chặn quyền): **giao diện hiện màn chặn nhưng do thiếu ma trận quyền ở stack, không phải do vai trò**, nên ảnh stack thật của các bước này không chứng minh việc chặn theo vai trò. Bằng chứng chặn theo vai trò: API thật `GET /payment-orders` qua gateway trả `403 PERMISSION_DENIED` cho owner, supplier, auditor (kiểm bằng curl), và test MSW của màn.

## Tài khoản

Đăng nhập demo, mật khẩu do người chạy nhập, không lưu trong repo:

- Tài chính: tài khoản có vai trò `FINANCE_APPROVER` (chưa có trong dữ liệu demo).
- `owner@novaan.vn`, `supplier@phuminh.vn`, `auditor@scw.vn`: không có `payments:transfer`.

## Chuẩn bị

1. `RABBITMQ_UI_PORT=25680 docker compose up -d --build` trong `btl-backend`, rồi `pnpm dev` trong `btl-frontend`.
2. Mở `http://127.0.0.1:5173`.

## Kịch bản tài chính (cần tài khoản `FINANCE_APPROVER`)

1. Đăng nhập bằng tài khoản tài chính. **Mong đợi:** vào hệ thống; menu thấy "Duyệt chi".
2. Bấm "Duyệt chi" (`/approvals`). **Mong đợi:** danh sách lệnh chi của tổ chức; mỗi dòng có mã mốc, số tiền đủ đồng (rê chuột thấy tooltip), quyết định, trạng thái và liên kết "Mở". Chưa có lệnh thì hiện "Chưa có lệnh chi nào."
3. Nếu payment trả 503: **Mong đợi:** thông báo "Chưa nối execution và decision"; không có dòng lệnh chi nào.
4. Bấm "Mở" ở một dòng (`/approvals?order=<id lệnh>`). **Mong đợi:** màn gọi `GET /payment-orders/{id}` (không lọc từ danh sách), hiện lệnh chi: quyết định, số tiền đủ đồng, mã băm quyết định, các dòng "Hạn thanh toán", "Lãi chậm trả" ghi "Chưa hỗ trợ", nút "Gửi lại lệnh chi" bị khoá.
5. Mở `/approvals/<mã hợp đồng>/<số mốc>`. **Mong đợi:** màn hai cột với thanh các bước xử lý; thẻ kết quả (Giá trị mốc, Tiền phạt "—", Đủ điều kiện chi); mục Bằng chứng, Vai trò phê duyệt, khối bỏ phiếu bị khoá kèm thông báo; nếu execution không trả lời, thông báo "Chưa xác định được mã mốc tương thích" và không có lời gọi lệnh chi nào.
6. Bấm Từ chối, Yêu cầu bổ sung, Phê duyệt. **Mong đợi:** không có gì xảy ra (nút bị khoá), không có request nào tới `/payment-orders`.
7. Tìm nút "Lập lệnh chi". **Mong đợi (hiện tại):** nút bị khoá kèm cảnh báo "Chưa xác định được mã mốc tương thích"; bấm không mở hộp xác nhận, không gửi request. Khi hai bên chốt mã mốc và bỏ khoá: bấm nút, xác nhận, nhận một `POST /payment-orders` với `Idempotency-Key` và thân `{ "milestoneId": <mã execution trả> }`; 201 hiện lệnh chi; 503 hiện "Không có lệnh chi nào được tạo", bấm lại dùng cùng khoá.

## Kịch bản bị chặn quyền (xem lưu ý về ma trận quyền ở trên)

8. Đăng nhập `owner@novaan.vn`, mở `/approvals`. **Mong đợi:** màn "Bạn không có quyền mở màn này", không có dữ liệu lệnh chi, không gọi `/payment-orders`.
9. Mở `/approvals/CT0103/2`. **Mong đợi:** như bước 8.
10. Lặp lại với `supplier@phuminh.vn` và `auditor@scw.vn`. **Mong đợi:** như bước 8.

Chạy lại ảnh các bước 7–9:

```bash
pnpm screenshots --scenario docs/kich-ban/payment-approval-owner.scenario.json
pnpm screenshots --scenario docs/kich-ban/payment-approval-supplier.scenario.json
pnpm screenshots --scenario docs/kich-ban/payment-approval-auditor.scenario.json
```

Ảnh (1280 px · 390 px):

- Owner: [danh sách](anh/payment-approval-owner-1280-04-danh-sach-bi-chan.png) · [390](anh/payment-approval-owner-390-04-danh-sach-bi-chan.png); [một mốc](anh/payment-approval-owner-1280-07-mot-moc-bi-chan.png) · [390](anh/payment-approval-owner-390-07-mot-moc-bi-chan.png)
- Supplier, auditor: cùng tên, thay `owner` bằng `supplier` hoặc `auditor`.
- Màn tài chính ở 390 px (dữ liệu stub): `../bao-cao/anh-giao-dien/approvals-390.png`, `../bao-cao/anh-giao-dien/approval-milestone-390.png`.

## Đối chiếu với CodeCash (ảnh thật của bản cũ)

Bản CodeCash được chạy từ **một bản sao tạm** của repo (cài phụ thuộc và dữ liệu ở thư mục tạm, repo gốc không đổi), tài khoản `finance@novaan.vn`, màn `/approvals/CT0103/2`. BTL chụp từ bản build với **dữ liệu stub** phản chiếu mốc đó (BTL chưa có execution thật). Hai bên cùng viewport; ảnh BTL **không phải stack thật**.

Ảnh: [so sánh 1280 px](anh/payment-approval-so-sanh-1280.png) · [so sánh 390 px](anh/payment-approval-so-sanh-390.png); ảnh riêng: `payment-approval-codecash-{1280,390}.png`, `payment-approval-btl-stub-{1280,390}.png`.

| Phần | Giữ nguyên | Khác |
| --- | --- | --- |
| Khung, tiêu đề, dòng hợp đồng | Có | Breadcrumb "Duyệt chi" thay "Việc cần làm"; không có nút "Hướng dẫn" (khung chung BTL chưa có); thanh bên theo menu BTL |
| Thanh các bước (Chứng từ, Phê duyệt, Tranh chấp, Quyết định) | Bố cục, biểu tượng, màu | Số liệu ghi "đã đạt" theo mục chờ của execution; "Quyết định": "Chưa có quyết định" thay "Tạm giữ" |
| Văn bản hợp đồng bên trái | Có, cùng cảnh báo khi không có tệp | Không có tệp vì BTL chưa có API `contract-files` |
| Thẻ kết quả | Ba thẻ số liệu, câu giải thích | Tiền đủ đồng (`740.000.000 ₫`) thay "740,00 triệu"; Tiền phạt, Đủ điều kiện chi là "—" vì chưa có API quyết định |
| Bằng chứng hợp lệ | Cấu trúc hàng PDF + nút "Xem" | Danh sách rỗng, có ghi chú (execution chưa trả bằng chứng) |
| Vai trò phê duyệt | Cấu trúc các bước | Danh sách rỗng, có ghi chú |
| Ghi chú, Từ chối, Yêu cầu bổ sung, Phê duyệt | Có | Bị khoá kèm thông báo (chưa có API bỏ phiếu) |
| Lập lệnh chi | — | Khối mới của BTL, đang khoá vì chưa xác minh được mã mốc |

## Ma trận kiểm thử tài khoản tài chính

| Bước | Chạy được hôm nay trên stack thật? | Cách kiểm hiện tại |
| --- | --- | --- |
| 1. Đăng nhập tài chính | Không: chưa có tài khoản `FINANCE_APPROVER` | Test MSW với người dùng có `payments:transfer` |
| 2. Mở Duyệt chi | Không (cùng lý do) | Test MSW; ảnh stub 390 px |
| 3. Xem danh sách lệnh | Không | `PaymentApprovalPage.test.tsx` |
| 4. Mở chi tiết lệnh | Không | Test: gọi `GET /payment-orders/{id}`, không lấy từ danh sách |
| 5. Kiểm tra trạng thái | Không | Test: `APPROVED` + các dòng "Chưa hỗ trợ" |
| 6. Tạo lệnh khi mã mốc đã xác nhận | Không: mã mốc chưa xác minh, execution chưa có API | `PaymentApprovalCreate.test.tsx` mở khoá bằng mock; sản phẩm đang khoá |
| 7. Kiểm tra 503 | Không | Test: thông báo, không tạo lệnh giả |
| 8. Kiểm tra `Idempotency-Key` | Không | Test: một khoá cho một mốc, thử lại giữ khoá, bấm đôi chỉ gửi một request |
| 9. Người không có quyền | **Một phần**: API thật trả 403 cho owner, supplier, auditor; giao diện bị chặn nhưng do thiếu ma trận quyền (mọi vai trò đều bị chặn) | Test MSW: người thiếu `payments:transfer` không thấy dữ liệu và không gọi API |
