# Xem chi tiết từng bước xử lý mốc

Dùng tài khoản demo `owner@novaan.vn` trên stack BTL có hợp đồng đã ký `B010-2026-0001`. Mở mốc 1 ở `/contracts/B010-2026-0001/milestones/1/decision` hoặc `/submissions/B010-2026-0001%3A1`.

1. Rê chuột vào **Chứng từ**. Hộp hiện điều kiện ký, bên thực hiện, ngày hoàn tất, hạn và ngày hết ân hạn nếu lần đánh giá có các dữ kiện đó.
2. Rê chuột vào **Phê duyệt**, rồi **Tranh chấp**. Hộp phê duyệt hiện vai trò và tiến độ duyệt. Hộp tranh chấp hiện tình trạng và nội dung của vụ việc, hoặc xác nhận không có tranh chấp mở khi API trả danh sách rỗng.
3. Rê chuột vào **Quyết định** để xem lý do, luật, kết quả về số tiền và thời điểm đánh giá. Hộp **Chi trả** hiện bên mua, vai trò tài chính và thông tin lệnh chi hiện có.
4. Dùng `Tab` thay cho chuột để xem từng bước. `Escape` đóng hộp. Liên kết trên thẻ tiếp tục mở màn xử lý theo quyền của tài khoản.
5. Dùng hợp đồng `CT0104` để đối chiếu dữ liệu nhập cũ. Hộp giữ tên bên và hạn từ Execution. Trường chưa được backend cung cấp hiển thị **Chưa có dữ liệu**. Ca lỗi đọc Execution `403` có trong kiểm thử thành phần.

Chạy kịch bản bàn phím bằng `pnpm screenshots --scenario docs/kich-ban/execution-journey-hover.scenario.json`. Các ca kiểm thử thành phần cũng kiểm tra mở hộp bằng rê chuột cho cả năm bước.

## Ảnh đối chiếu điều kiện chứng từ của mốc 1, hợp đồng CT0104

| Chiều rộng | CodeCash | BTL |
| --- | --- | --- |
| 1280 px | [CodeCash](anh/execution-journey-hover/codecash-1280.png) | [BTL](anh/execution-journey-hover/btl-1280.png) |
| 390 px | [CodeCash](anh/execution-journey-hover/codecash-390.png) | [BTL](anh/execution-journey-hover/btl-390.png) |

CodeCash cung cấp dữ liệu chi tiết từng điều kiện qua API đọc mốc. BTL đọc từ Execution, Decision và lịch sử mốc theo quyền; dữ liệu nhập cũ có thể thiếu tên người thực hiện, thời gian chờ và thông tin luật.
