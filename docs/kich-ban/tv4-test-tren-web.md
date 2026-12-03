# TV4 — Kịch bản bấm thử trên web

## Chuẩn bị

- Mở [web TV4](http://127.0.0.1:5183/login). Nếu chạy lại từ worktree TV4 trên Windows, dùng `pnpm.cmd exec vite --host 127.0.0.1 --port 5183 --strictPort`.
- Backend local chạy qua gateway ở cổng 3000. Trong `btl-backend`, đặt `$env:RABBITMQ_UI_PORT = "25680"` rồi chạy `docker compose up -d --build --wait`.
- Tài khoản demo dùng mật khẩu `Passw0rd!` gồm `owner@novaan.vn` (chủ hợp đồng), `supplier@phuminh.vn` (nhà cung cấp), `auditor@scw.vn` (kiểm toán).
- Có thể mở `CT0104` để kiểm giao diện và điều hướng. Để ghi chứng từ, phê duyệt hoặc mở tranh chấp, tạo hợp đồng riêng mới ký bằng `node scripts/e2e.mjs` trong `btl-backend`. Ghi lại mã ở bước 2 và xác nhận bước 9 báo execution đã nhận hợp đồng.
- Chuẩn bị hai tệp khác nhau có nội dung, một PDF làm biên bản giao hàng và một PDF làm hóa đơn. Dùng hai tệp khác nhau để tránh trùng SHA-256. Ghi giá trị đồng của mốc giao hàng và tên, mã số thuế hai bên nếu hợp đồng có lưu.

Ví dụ cho hợp đồng demo mới trên stack đã dùng để bàn giao: mốc 2 có giá trị 400.000.000 ₫.
Nhập 360.000.000 ₫ tiền trước thuế và 40.000.000 ₫ VAT để thử ca đúng. Dùng mốc 4 cho ca tranh chấp.

## Thử quyết định và chi trả trên cổng 5183

Chế độ kiểm thử tự bật ở bản Vite local cổng 5183. Khung bên trái có PDF mẫu. Chứng từ, phê duyệt mốc và tranh chấp lấy từ execution như các bước bên dưới. Nghiệm thu, quyết định có nhãn **Mô phỏng** và lệnh chi mẫu dùng để thử giao diện. Các thao tác nghiệm thu và chi trả mẫu lưu trong trình duyệt theo từng mốc.

1. Mở [mốc giao hàng B010-2026-0003](http://127.0.0.1:5183/contracts/B010-2026-0003/milestones/2/decision). Nếu mốc đang chờ duyệt, **Chi trả** hiện điều kiện còn thiếu và chưa có nút duyệt lệnh.
2. Đăng nhập nhà cung cấp. Ở **Quyết định → Đề nghị nghiệm thu**, bấm **Gửi đề nghị nghiệm thu mẫu**. Đổi sang tài khoản chủ hợp đồng trong cùng trình duyệt rồi bấm **Xác nhận nghiệm thu mẫu**. Đây là thao tác riêng với phê duyệt mốc.
3. Ở **Phê duyệt**, chủ hợp đồng duyệt mốc trên execution. Khi mốc đủ điều kiện, phần duyệt hiện nút **Mở chi trả mô phỏng**. Mở **Quyết định** để xem lý do và số tiền. Nếu chưa có kết quả chấm thật, thanh tiến trình và thẻ quyết định cùng hiện **Cho chi (mô phỏng)**.
4. Bấm **Chi trả → Duyệt lệnh mẫu → Gửi lệnh mô phỏng**. Màn hiện **Đã gửi lệnh chi mô phỏng**. Tải lại để kiểm tra trạng thái đã lưu. **Chạy lại lệnh mẫu** đặt lại bước chi trả mô phỏng của mốc.
5. Mở [mốc có tranh chấp B010-2026-0002](http://127.0.0.1:5183/contracts/B010-2026-0002/milestones/2/decision). Khi tranh chấp còn mở, quyết định mô phỏng hiện **Tạm giữ** và chi trả bị chặn.
6. Có thể thử riêng bước 4 ngay trên [mốc mẫu CT0104](http://127.0.0.1:5183/contracts/CT0104/milestones/2/decision#demo-payment) khi mốc này có trạng thái chờ chấm.

Ảnh kiểm thử trên cổng 5183 gồm [nghiệm thu](anh/tv4-mo-phong-2-1280.png),
[lệnh đã gửi ở 1280 px](anh/tv4-mo-phong-4-1280.png), [lệnh mẫu ở 390 px](anh/tv4-mo-phong-4-390.png),
[ca tranh chấp](anh/tv4-mo-phong-5-1280.png) và [PDF mẫu trên di động](anh/tv4-mo-phong-pdf-390.png).

## Thử luồng ngoại lệ chứng từ BR-19

Dùng [mốc 1 của hợp đồng TV4-EXCEPTION-DEMO](http://127.0.0.1:5183/contracts/TV4-EXCEPTION-DEMO/milestones/1/decision#exceptions).
Chứng từ mẫu `BIEN-BAN-MAU-1` do bên mua ghi sai thẩm quyền. Hồ sơ đề xuất và quyết định được lưu qua API execution thật.

| Bước | Thao tác                                                                                                                                       | Kết quả mong đợi                                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Đăng nhập `owner@novaan.vn`. Trong **Ngoại lệ**, chọn `BIEN-BAN-MAU-1`, nhập lý do và bấm **Đề xuất vô hiệu**.                                 | Hồ sơ hiện **Chờ duyệt**. Chủ hợp đồng thấy thông báo chờ kiểm soát viên.                                                        |
| 2    | Tải lại trang ở cùng tài khoản.                                                                                                                | Đề xuất vẫn hiện. Chủ hợp đồng không có nút **Duyệt vô hiệu**. Nhà cung cấp không có quyền đọc hồ sơ ngoại lệ.                   |
| 3    | Đăng nhập `controller@novaan.vn`, vào **Việc cần làm → Đến lượt tôi** và mở **Duyệt đề xuất ngoại lệ**. Bấm **Từ chối** để kiểm nhánh trả lại. | Hồ sơ hiện **Đã từ chối**, mốc giữ trạng thái **Tạm giữ** và đề xuất rời hộp việc.                                               |
| 4    | Chủ hợp đồng gửi lại đề xuất cùng chứng từ. Kiểm soát viên chọn **Duyệt vô hiệu**.                                                             | Hồ sơ mới hiện **Đã duyệt**. Mốc chuyển **Chờ chứng từ** nếu chưa có chứng từ thay thế đúng quyền. Lịch sử vẫn giữ chứng từ gốc. |
| 5    | Đăng nhập nhà cung cấp và mở **Chứng từ** để nộp biên bản giao hàng hợp lệ.                                                                    | Chứng từ mới được ghi, execution cập nhật trạng thái mốc theo các điều kiện còn lại.                                             |

[Ảnh đề xuất ở 1280 px](anh/tv4-ngoai-le-1-1280.png) và [ảnh đã duyệt ở 390 px](anh/tv4-ngoai-le-4-390.png) dùng mốc demo số 2.

Ảnh hộp việc của kiểm soát viên ở [1280 px](anh/tv4-ngoai-le-hop-viec-1280.png) và [390 px](anh/tv4-ngoai-le-hop-viec-390.png) dùng đề xuất đang chờ ở mốc số 1.

## Kịch bản bấm và kết quả mong đợi

| Bước | Thao tác                                                                                                                                                     | Kết quả mong đợi                                                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Đăng nhập nhà cung cấp. Mở **Việc cần làm** ở menu.                                                                                                          | Có các ô nhóm, tab trong bảng và hành động trên từng dòng. Số trên menu là các việc đến lượt tài khoản hiện tại.                                                     |
| 2    | Bấm lần lượt **Sắp tới lượt tôi**, **Đang chờ**, **Tất cả** và tìm theo mã hợp đồng mới.                                                                     | Tab đổi nhóm và bảng lọc các dòng theo mã hoặc tên, giữ nguyên số liệu của các nhóm. Mở menu dòng và chọn **Xem chi tiết** để thấy nhóm, mốc và điều kiện liên quan. |
| 3    | Vào **Thực hiện hợp đồng**, mở dòng hợp đồng vừa ký. Bấm mở mốc giao hàng, rồi đổi sang tab **Hồ sơ & sự kiện** và **Lịch sử trạng thái**.                   | Bố cục timeline và thanh tab theo CodeCash. Tiền hiển thị bằng đồng. Các tab đọc hồ sơ và lịch sử của hợp đồng đang mở.                                              |
| 4    | Trở lại mốc giao hàng, mở khu làm việc chứng từ.                                                                                                             | Ở desktop, hợp đồng nằm bên trái, các ô chứng từ bên phải. Ở 390 px, **Xem hợp đồng** mở ngăn xem. Các ô biên bản giao hàng và hóa đơn xuất hiện riêng.              |
| 5    | Bấm chọn hoặc kéo PDF biên bản vào ô giao hàng. Bỏ tệp, rồi chọn lại.                                                                                        | Tên tệp xuất hiện trong chính ô giao hàng. Bỏ tệp chỉ xóa đính kèm trong phiên, chưa ghi hồ sơ.                                                                      |
| 6    | Gắn PDF thứ hai vào ô hóa đơn. Nhập ký hiệu, số, ngày hợp lệ, mã số thuế hai bên, tiền trước thuế và VAT. Cố tình để tổng khác giá trị mốc rồi bấm đính kèm. | Biểu mẫu báo tổng tiền phải bằng giá trị mốc. Tệp giao hàng đang chọn vẫn còn.                                                                                       |
| 7    | Sửa tiền trước thuế và VAT sao cho tổng đúng giá trị mốc. Đính kèm hóa đơn rồi bấm **Nộp 2 chứng từ**.                                                       | Hồ sơ xuất hiện trong phần đã ghi với SHA-256, thông tin hóa đơn và trạng thái chưa xác minh. Khi tải lại trang, chứng từ đã ghi vẫn còn.                            |
| 8    | Đăng xuất nhà cung cấp, đăng nhập chủ hợp đồng. Từ hộp việc, mở mốc đang chờ vai trò của mình, xác nhận phê duyệt.                                           | Khi đúng lượt, nút Phê duyệt khả dụng. Thành công hiển thị thông báo và sau lượt duyệt cuối mốc chuyển chờ chấm.                                                     |
| 9    | Trở lại nhà cung cấp. Chọn một mốc còn mở chưa dùng, bấm **Tranh chấp** trên thanh tiến trình. Nhập lý do và mở tranh chấp.                                  | Khung xem hợp đồng và lịch sử tranh chấp ở cùng màn. Tranh chấp xuất hiện là đang mở, mốc tạm giữ. Nhà cung cấp không thấy nút giải quyết.                           |
| 10   | Đăng nhập chủ hợp đồng, vào lại tranh chấp. Chọn **Yêu cầu bổ sung thông tin**, nhập ghi chú rồi gửi. Sau đó chọn **Giải quyết**, nhập kết luận rồi gửi.     | Yêu cầu bổ sung xuất hiện trong lịch sử và giữ tranh chấp mở. Sau khi giải quyết, trạng thái đổi thành đã giải quyết và điều kiện chặn được cập nhật.                |
| 11   | Đăng nhập kiểm toán, dán URL của màn tranh chấp vừa dùng.                                                                                                    | Truy cập bị chặn theo quyền. Không thấy nội dung hợp đồng hoặc nút ghi thao tác.                                                                                     |
| 12   | Mở lại các màn ở 1280 px và 390 px.                                                                                                                          | Trang không tràn ngang ở 390 px. Bảng việc chuyển sang thẻ và ngăn xem hợp đồng mở được.                                                                             |

Ghi kết quả từng bước là **Đạt**, **Lỗi** hoặc **Bị chặn**. Khi có lỗi, ghi tài khoản, mã hợp đồng,
số thứ tự mốc và ảnh tại bước đó.

API chứng từ hiện ghi metadata, mã băm và hóa đơn. Phần tệp gốc đang chờ tích hợp lưu trữ và xác minh.
Các thông tin CodeCash như thời gian chờ chi tiết và rủi ro phạt chỉ xuất hiện khi API có dữ liệu hỗ trợ.

Kịch bản riêng của màn [chi tiết](restore-milestones.md), [chứng từ](execution-evidence.md),
[tranh chấp](execution-dispute.md) và [việc cần làm](execution-tasks.md).

Để kiểm phần đọc và chụp ảnh trên stack thật, chạy:

```powershell
pnpm.cmd screenshots --url http://127.0.0.1:5183 --scenario docs/kich-ban/tv4-test-tren-web.scenario.json
```
