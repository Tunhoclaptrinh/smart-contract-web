# Checklist chức năng Tổng quan

| Khối | Kết quả | Giữ từ bản mới / lý do đổi |
| --- | --- | --- |
| Banner, việc của bạn, thông báo, nút làm ngay/xem, carousel | Giữ toàn bộ bản đã port | API thật, lỗi tải hộp việc, giảm chuyển động, a11y |
| Action bar: hộp việc, tải/soạn hợp đồng, danh sách, ngoại lệ, nhật ký, xác minh, CSV, PDF, làm mới | Khôi phục khung cũ | Quyền route; nhật ký sang /audit/entries; xác minh chưa có route nên bị chặn; CSV/PDF bị chặn khi chưa có audit export |
| Shortcut kết quả Data Pack | Bỏ có lý do | Công cụ chấm Data Pack đã loại khỏi BTL |
| 6 KPI cũ (đến lượt, hợp đồng, đã chi, được chi, giữ, phạt) | Giữ đủ | Số liệu không có nguồn là dấu gạch/chưa khả dụng, không suy từ trạng thái mốc |
| KPI giá trị hợp đồng, số mốc, quá hạn, thông báo chưa đọc | Giữ thêm từ BTL | Chuỗi tiền nguyên đồng qua Money; quyền đọc executions |
| Thanh 5 loại tiền và legend | Giữ khung/nhãn | Không dựng tỷ lệ tiền khi thiếu quyết định, thanh toán |
| Thanh tiền theo trạng thái lịch dự kiến của BTL | Giữ thêm | Ratio BigInt, không Number tiền; ghi rõ ước tính và giới hạn 200 hợp đồng |
| Biểu đồ tháng, legend 4 quyết định, kích thước 322, tháng trống | Khôi phục | Series quyết định chưa có API; chart dự kiến BTL vẫn hoạt động |
| Lịch, đổi tháng, chọn ngày, liên kết mốc | Giữ bản đã port | plannedVnd, Money; đường thực hiện hợp đồng hiện có |
| Cần xử lý + hạn + tiền + mở | Khôi phục | Chỉ dùng các mốc quá hạn biết từ execution; không bịa dispute/confidence/sequence warning |
| Lý do giữ tiền | Khôi phục khung | Thông báo chưa khả dụng khi chưa có API nguyên nhân |
| Phân bố hợp đồng/mốc + bộ chuyển | Khôi phục | Lifecycle ACTIVE/CLOSED/UNKNOWN thật; quyết định mốc chưa khả dụng |
| Bảng 7 cột: hợp đồng, trạng thái, tiến độ, giữ, vấn đề, hạn tiếp, thao tác | Khôi phục đủ | 3 cột ở mobile như cũ; không xếp hạng theo số tiền giữ chưa có; link chi tiết sang execution |
| Xuất CSV đủ các phần + bản in CSS | Giữ mã/khung | Chặn thao tác trước khi endpoint audit export được cung cấp, theo xác nhận của người dùng |
| CSS module | Nguyên văn bản cũ | Dashboard CSS vốn đã giống hoàn toàn; không đổi nền |
| Test cũ | Giữ tất cả | Chép thêm hai test report, hai test tháng; thêm hồi quy thiếu nguồn/quyền/lỗi và tương tác |

Không suy diễn bộ luật/tiền/đánh giá ở trình duyệt. Các lệnh gọi thật nằm ở api.ts và API audit/tasks đang có; endpoint tổng hợp quyết định, nguyên nhân giữ tiền, tổng thanh toán và POST audit export chưa có. Không gửi request tới endpoint giả.

Bổ sung kiểm tra liên kết: audit tổng quát hoạt động; audit theo hợp đồng bị chặn vì màn audit hiện chưa nhận bộ lọc hợp đồng. Không thay đổi feature audit. Nút xác minh chưa có route nên giữ trạng thái chưa khả dụng.

Inbox BTL chưa hỗ trợ bộ lọc dueMonth; chú thích biểu đồ tháng ghi rõ giới hạn này. Khi task request lỗi, KPI không bị biến thành 0 và thông báo lỗi được giữ.
