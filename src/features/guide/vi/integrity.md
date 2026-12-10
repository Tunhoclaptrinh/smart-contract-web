# Kiểm tra toàn vẹn

Đăng nhập bằng tài khoản kiểm toán và mở [Kiểm tra toàn vẹn](/integrity). Chọn **Kiểm tra lại** để lấy kết quả mới. Mỗi thẻ hiển thị số mục đã niêm phong, số mục chờ niêm phong, mã băm đầu chuỗi và sai lệch đầu tiên nếu có.

## Sao chép và đối chiếu

1. Trong [Nhật ký kiểm toán](/audit/entries), lọc theo nguồn và mở **Xem chi tiết**. **Mã băm bản ghi** là dấu vân tay SHA-256 của mục nhật ký. **Mã băm trước** là liên kết tới mục liền trước trong chuỗi đó.
2. Bấm nút sao chép cạnh mã. Clipboard nhận đủ 64 ký tự hex. Khi lưu hoặc chuyển mã, ghi kèm **nguồn, số thứ tự và loại mã** để người nhận mở đúng giá trị.
3. Bấm **Đối chiếu** cạnh giá trị muốn kiểm, dán mã tham chiếu rồi bấm **So sánh mã băm**. Giao diện báo khớp, khác hoặc sai định dạng. Kết quả chỉ xác nhận hai giá trị bằng nhau. Để kiểm rằng chuỗi còn nguyên vẹn và chữ ký của mốc neo hợp lệ, kiểm toán viên dùng **Kiểm tra lại**.
4. Trong **Chi tiết đầu chuỗi** và bảng **Mốc neo đã ghi**, đối chiếu theo đúng nguồn và số thứ tự. Đầu chuỗi hiện tại có thể khác mốc neo cũ vì đã có thêm mục nhật ký.

## Đối tác xác minh hợp đồng

Đối tác cầm bản PDF đã ký dùng [Xác minh công khai](/public/verify) của phần Ký số (TV3). Đối tác chọn PDF hoặc dán mã SHA-256 **của tệp PDF đã ký**. Mã băm trên Nhật ký và Toàn vẹn thuộc về các mục kiểm toán. Khi trao đổi với đối tác, gửi mã của tệp từ hồ sơ ký.
