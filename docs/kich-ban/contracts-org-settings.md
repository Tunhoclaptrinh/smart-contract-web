# Kịch bản: cài đặt riêng của công ty (điều khoản chuẩn, mức duyệt, mẫu riêng)

Chạy: `pnpm screenshots --scenario docs/kich-ban/term-standards.scenario.json` và
`--scenario docs/kich-ban/term-warnings.scenario.json` (web + bộ compose đang chạy). Duyệt ngoại lệ: `deviation-review` (bước 3, người soạn), `deviation-review-legal` (kiểm soát viên: nút duyệt, hộp từ chối), rồi từ chối một lần (API hoặc nút) và chạy `deviation-review-owner` (dòng bị từ chối, tab Lịch sử). Cần kiểm soát viên là thành viên của B010-2026-0088.

1. Quản trị hệ thống mở **Quản trị hệ thống → Điều khoản chuẩn**: bốn điều khoản (phạt chậm/ngày,
   trần phạt, ngày ân hạn, thời hạn thanh toán), mỗi điều khoản có mức chuẩn, mức chấp nhận được và
   ba vùng (đạt chuẩn, cần xem xét, không chấp nhận). Nhãn "Mặc định của nền tảng".
   Ô **Áp dụng cho** ở đầu trang: "Bộ chung (mọi loại hợp đồng)" hoặc một loại hợp đồng. Chọn
   "Dịch vụ": nhãn "Đang dùng bộ chung"; Lưu thì thành "Đã đặt riêng cho loại này", có nút "Về bộ
   chung". Bản nháp loại Dịch vụ so với bộ này, loại khác vẫn so với bộ chung.
2. ORG_ADMIN mở cùng trang: nhãn "Đang dùng mặc định"; sửa rồi Lưu thì thành "Đã đặt riêng cho công
   ty", có nút "Về mặc định". Trang **Mức duyệt theo giá trị** giống vậy.
3. Chủ hợp đồng mở bản nháp có điều khoản lệch chuẩn (ví dụ thanh toán 10 ngày): đầu trang có hộp
   "1 điều khoản lệch chuẩn của công ty" với nhãn "Không chấp nhận" hoặc "Cần xem xét". Không chặn
   gửi ký.
   Với điều khoản "Không chấp nhận", hộp ghi "Cần pháp chế hoặc kiểm soát viên duyệt ngoại lệ";
   "Chuyển sang ký" bị từ chối đến khi LEGAL_REVIEWER hoặc ADMIN_AUDITOR (thành viên hợp đồng,
   không phải người soạn) bấm "Duyệt ngoại lệ". Sửa điều khoản sau khi duyệt thì phải duyệt lại.
   Người duyệt cũng bấm được "Từ chối" (bắt buộc ghi lý do); người soạn thấy dòng đỏ "… đã từ chối
   lúc …: “lý do”", sửa điều khoản rồi xin duyệt lại. Tab **Lịch sử trạng thái** ghi từng lần
   duyệt, từ chối kèm lý do.
4. Bước 3 (thành viên) của bản nháp có điều khoản "Không chấp nhận" mà chưa có Cán bộ hợp đồng
   bên mua hoặc kiểm soát viên: hộp vàng nhắc thêm một người như vậy (họ chỉ thấy bản nháp khi là
   thành viên).
5. Khi soạn (bước 1), gõ trần phạt 6 %: ô báo vàng "Cần xem xét: chuẩn công ty là từ 8,00 %", kèm
   nút "Dùng mức chuẩn" và hướng dẫn của công ty. Đọc hợp đồng từ file: dòng phạt, thanh toán ghi
   "Lệch chuẩn công ty: …" trước khi lấy vào biểu mẫu. Cảnh báo theo bộ chuẩn của loại hợp đồng
   đang chọn.
6. ORG_ADMIN ở **Mẫu hợp đồng**, **Loại hợp đồng**: dòng chung có nhãn "Mẫu chung", chỉ xem; dòng
   của công ty có nhãn "Của công ty", sửa được. Menu dòng chung có "Sao chép thành của công ty"
   (mẫu hợp đồng, mẫu mốc). Không thêm được loại chứng từ (chỉ nền tảng).

Lưu ý: menu và route của ORG_ADMIN cần quyền `contract-templates:*`, `milestone-templates:*` trong
ma trận quyền của identity (trưởng nhóm đồng bộ, hoặc quản trị hệ thống cấp ở màn Ma trận phân
quyền). Ảnh bước 2 và 6 chưa chụp được trên máy demo vì lý do đó; test tự động có đủ.
