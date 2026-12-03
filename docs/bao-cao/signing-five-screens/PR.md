# TV3: giao diện ký hợp đồng và xác minh

Ngày chuẩn bị PR: 03/12/2026. Nhánh nguồn: `feat/signing-five-screens`; nhánh đích: `main`.

## Phạm vi

| Màn               | Đường dẫn                                | Kết quả                                                                                    |
| ----------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| Đặt vị trí chữ ký | `/contracts/:contractId/sign-positions`  | Đọc PDF thật, đặt và chỉnh ô ký, kiểm tra chồng lấn, xem trước và tạo phiên                |
| Trình tự ký       | `/contracts/:contractId/signing`         | Thứ tự và trạng thái từ backend; chỉ bật ký khi đúng lượt                                  |
| Chọn cách ký      | `/contracts/:contractId/signing/:stepNo` | Xem tài liệu/hash, chọn phương thức, gửi yêu cầu có idempotency key                        |
| Thiết bị ký       | `/device`                                | Xem yêu cầu đang chờ; nhập mã khi backend có challenge; phân biệt duyệt mã với ký hoàn tất |
| Xác minh chữ ký   | `/verify/:contractId?`                   | Chọn hợp đồng, chạy kiểm tra bất đồng bộ, xem bằng chứng từng chữ ký, tải PDF và xuất JSON |

Thêm danh sách phiên ký `/signing`, tạo phiên `/signing/new` và xác minh công khai `/public/verify`.
Chỉ hợp đồng `AGREED` sau xác nhận của hai bên được đưa vào danh sách tạo phiên. Không tự xác nhận thay người dùng.

Các sửa lỗi đi kèm: Việt hóa thông báo, xóa lỗi cũ sau khi lưu thành viên thành công, giữ nguyên PDF khi cập nhật màn đặt vị trí; tên người đang thao tác lấy từ tài khoản thay cho `u-owner`. Với người khác, chỉ dùng tên backend cung cấp, thiếu tên thì báo rõ. Không đổi mã định danh hoặc tự đặt họ tên.

Tên hợp đồng thử nghiệm dạng `Newman TV3 <uuid>` được đổi nhãn hiển thị thành tên dễ đọc; không sửa PDF hoặc snapshot đã ký.
Backend/Newman/F3 không thuộc PR frontend này.

## Tái sử dụng CodeCash

Bảng đối chiếu nguồn, thành phần và lý do điều chỉnh API nằm trong [IMPLEMENTATION.md](../../../src/features/signing/IMPLEMENTATION.md).
Thống kê đối chiếu hiện tại nằm trong [CODECASH_DIFF_STAT.txt](./CODECASH_DIFF_STAT.txt).

- Giữ vùng PDF, thanh trang/zoom, danh sách vị trí, bản xem trước, thẻ người ký, trạng thái chờ và giao diện thiết bị.
- API chuyển sang gateway của các service; tiền dùng chuỗi và `Money`; chữ qua i18next vi/en; quyền vẫn kiểm tra ở backend.
- Chứng thư, nhà cung cấp và thiết bị thương mại chưa được tích hợp thật. Không dựng giả bằng chứng backend còn thiếu.
- Ảnh bản mới có tại `anh/`, ở 1280 và 390 px. Đây là bằng chứng của những lần chạy được ghi trong báo cáo E2E, không phải ảnh đối chiếu trực tiếp với bản CodeCash đang chạy.
- Chưa có ảnh hai ứng dụng chạy cạnh nhau. Repo CodeCash giữ nguyên chỉ đọc; không chạy các thao tác ghi vào repo đó.

## Bằng chứng kiểm thử nghiệp vụ

[E2E_REPORT_2026-12-03.md](../../../src/features/signing/E2E_REPORT_2026-12-03.md) ghi lại luồng giao diện hoàn chỉnh của `B010-2026-0013`: soạn, phân công, hai bên xác nhận, đặt vị trí, ký hai lượt, xác minh và kích hoạt. Không dùng MSW trong luồng chính này. Màn thiết bị được kiểm thử giao diện bằng MSW; chưa chứng minh luồng thiết bị thương mại thật.

## Điểm cần xử lý trước khi merge

Kiểm tra trên nhánh nguồn ngày 03/12/2026:

- Build (gồm TypeScript), lint và định dạng riêng các tệp thay đổi: đạt.
- Signing, sửa lỗi bản nháp, trang rà soát và nhãn hợp đồng: **6 tệp test, 94 test đạt**.
- Chrome sau khi tạo lại cache Vite: `/verify` tải thành công ở 1280/390 px, không lỗi JavaScript hoặc tràn ngang.
- Lượt chạy lại toàn bộ coverage không hoàn tất, đã dừng sau khi không ghi thêm kết quả; không dùng lượt chạy này để khẳng định coverage đạt.
- Kiểm tra `check:base`, định dạng toàn repo và bundle budget chưa đạt, chi tiết bên dưới.

PR mở dạng **Draft** để review, chưa khẳng định đủ điều kiện merge.

1. `origin/main` đã có PR #47 `feat/signing-codecash` và nhiều cập nhật khác. Nhánh này xuất phát từ bản trước đó; cần đối chiếu và xử lý phần signing trùng/xung đột trước khi merge. Không ghi đè tự động các cập nhật mới.
2. Các thành phần `src/shared/ui/{ContractSideLayout,ContractPreviewPane,WizardStepper,PdfPageImage,SignaturePlacementPreview,DemoSignatureMarks,WorkflowContext}*` là bổ sung đã được người dùng cho phép. Nhưng CI `check-base-untouched` vẫn chặn chúng trên nhánh feature; cần đưa qua luồng core/base hoặc thống nhất vị trí thành phần với bản signing mới trên main. Không sửa kiểm tra CI để bỏ qua.
3. `pnpm format:check` báo 341 tệp; không format hàng loạt các tệp ngoài phạm vi PR. Kiểm tra riêng các tệp mới/sửa đạt.
4. `pnpm check:budget` báo entry JS 96,87 kB gzip, vượt ngưỡng 85 kB. Chưa xác định đầy đủ phần tăng do nền và phần feature; không tăng ngưỡng để che lỗi.
5. Checklist ảnh đối chiếu trực tiếp CodeCash và scenario theo mẫu repo chưa hoàn tất. Các kịch bản Chrome nghiệp vụ hiện nằm trong `src/features/signing/test/`.

Không merge PR khi các điểm tích hợp và CI trên chưa được xử lý.
