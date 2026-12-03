# Tích hợp giao diện ký trên nền PR #47

Ngày cập nhật: 03/12/2026. Nền tích hợp là `main` tại `f847482`, đã chứa PR #47 và các cập nhật hồ sơ tổ chức/tải CSV audit. PR #58 được cập nhật thành các cải tiến trên nền đó, thay vì đưa thêm một bộ 5 màn hình trùng nhau.

## Giữ lại từ PR #47

- Bố cục và thành phần của 5 màn: vị trí ký, trình tự, cách ký, thiết bị và xác minh; CSS và các panel được giữ.
- Luồng yêu cầu sửa tài liệu ở lượt ký thứ hai và thao tác sửa phiên `CHANGES_REQUIRED`.
- Bộ test của #47. Những ca bị thay đổi hành vi được cập nhật rõ: bắt đầu ký phải qua đặt vị trí; ký hợp lệ phải có hợp đồng nguồn; thiết bị dùng challenge API nếu chưa có gateway thiết bị riêng.
- Thành phần chỉ dùng cho ký nằm trong `src/features/signing/components`, không thêm vào `src/shared/ui` hoặc sửa chassis.
- Các thay đổi dashboard, milestone, payment và platform trên `main` không bị ghi đè.

## Bổ sung và sửa

1. Đọc đúng PDF từ backend bằng PDF.js, dùng số trang và kích thước thực để chuẩn hóa tọa độ. Thư viện và worker được tải khi cần, không đưa vào bundle chung.
2. Giữ mã PDF khi cập nhật màn đặt vị trí. Lưu vị trí rồi tạo phiên sau khi người dùng xác nhận, tránh tạo phiên trước bước đọc văn bản.
3. Có danh sách phiên `/signing` và trang tạo `/signing/new`; chỉ lọc `AGREED`, không tự xác nhận thay hai bên.
4. Trình tự vẫn hoạt động nếu phần xem PDF lỗi; chưa đến lượt thì nút ký bị vô hiệu hóa và có giải thích. Phiên mẫu mất hợp đồng nguồn chỉ đọc, không cho ký tiếp.
5. Xác minh chờ kết quả thật của job, tái sử dụng job khi polling, không suy ra chữ ký hợp lệ chỉ vì có proof. Chứng thư hết hạn/thu hồi không được coi là hợp lệ. Chữ ký mô phỏng đã được kiểm tra mật mã và chứng thư chưa kiểm tra được trình bày tách biệt.
6. Không bịa hạn chứng thư hoặc mặc định tài liệu có một chữ ký. Công khai/hash/PDF dùng kết quả backend; lỗi mạng không báo nhầm là tệp không phải PDF.
7. Thiết bị ký có nhánh dùng challenge của signing service. Mã được duyệt chỉ có nghĩa đang chờ ký, không đồng nghĩa backend đã ký xong. Giữ nhánh thiết bị độc lập của #47 cho khi có provider tương ứng.
8. Giữ idempotency key khi gửi lại cùng một thao tác ký. Giữ luồng từ chối và sửa tài liệu của #47.
9. Việt hóa lỗi; hiển thị họ tên tài khoản hiện tại thay ID trong phần đặt chữ ký. Tên người khác dùng dữ liệu backend, thiếu thì ghi rõ. Đổi nhãn hiển thị hợp đồng kiểm thử cũ; không sửa PDF/snapshot đã ký.

## Phần đã tách riêng

[PR #61](https://github.com/Tunhoclaptrinh/smart-contract-web/pull/61) chỉ gồm 3 tệp: sửa cảnh báo còn hiện sau khi lưu bản nháp và sửa test kiểm tra nội dung CSV. Có 19 test liên quan đạt. Review/merge #61 trước; #58 tạm đặt nhánh đích là nhánh #61 để diff chỉ hiện thay đổi signing, rồi chuyển lại `main` sau khi #61 được merge.

## Kiểm tra

- Toàn bộ bộ test trước hai cập nhật main cuối: **83 tệp, 512 test đạt**; coverage statements **84,50%**, branches **74,58%**, functions **84,29%**, lines **86,09%**.
- Sau khi gộp main `f847482`: chạy thêm các test API signing, thiết bị, hồ sơ tổ chức và tải CSV: **4 tệp, 26 test đạt**. Các test signing trong lượt này có giao với lượt toàn bộ, không cộng hai số thành tổng test khác nhau.
- Build/TypeScript, lint, định dạng và bundle budget đạt; entry JS khoảng **79,93 kB gzip**, dưới ngưỡng 85 kB.
- `check:base` đạt; chỉ thay mục điều hướng được phép trong `src/shared/layout/navConfig.ts`, không sửa `src/shared/ui` hoặc `packages`.

Kết quả cuối và ảnh kèm theo được cập nhật trong PR. Chạy build, lint, format, coverage và bundle budget trên bản tích hợp; không thay ngưỡng hoặc bỏ kiểm tra CI. Các cảnh báo định dạng diện rộng trên Windows trước đó chủ yếu do CRLF; chuẩn hóa xuống dòng không tạo thay đổi nội dung trong phần nền.

Scenario chuẩn `docs/kich-ban/signing-entry.scenario.json` đã đạt cả desktop/mobile, gồm danh sách, tạo phiên, lỗi bỏ trống mã và trang công khai. Có 8 ảnh tại `docs/kich-ban/anh/signing-entry`.

Test tải CSV được tách sang #61, không nằm trong diff signing của #58. Không đổi hành vi tính năng audit.

Chrome kiểm tra hợp đồng `B010-2026-0019`: PDF thật, đặt vị trí, ký hai tài khoản và xác minh. Có 16 trạng thái ở 1280/390 px, không tràn ngang hoặc ngoại lệ JavaScript. Lần đầu bộ chạy dừng ở selector của trang công khai do tên selector khác #47; đã sửa selector và hoàn tất màn công khai riêng, không tạo thêm hợp đồng. Dữ liệu kết quả chính là `ACTIVE`/`COMPLETED`, job xác minh `VERIFIED`, chứng thư `NOT_CHECKED` trong chế độ mô phỏng.

Màn thiết bị được kiểm tra thành công/sai mã/hết hạn/khác tài khoản bằng MSW. Không coi đó là thử nghiệm USB Token hoặc CA thương mại thật.

## Đối chiếu CodeCash

PR #47 đã có báo cáo và scenario chuyển 5 màn. Bản này giữ cấu trúc đó, chỉ điều chỉnh API, cách đọc PDF và các lỗi được mô tả ở trên. Repo `codecash` giữ nguyên chỉ đọc. Ảnh trong báo cáo là bản tích hợp; không khẳng định đã chạy CodeCash song song để chụp đối chiếu trực tiếp.

## Phạm vi PR

Chỉ frontend, tài liệu và test frontend. Không đưa Newman/F3/backend vào PR này; không sửa nội dung hoặc trạng thái hợp đồng do người dùng tạo để ép luồng ký chạy qua.
