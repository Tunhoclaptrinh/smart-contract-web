# Khôi phục Tổng quan

Tài khoản: `owner@novaan.vn` (`Passw0rd!`) có `contracts:read`, `tasks:read`.
Dữ liệu: một hợp đồng ACTIVE mới, có mốc mang `dueDate`, `plannedVnd` và điều kiện đang chờ.

1. Mở `/dashboard`: thấy banner, việc của bạn và thông báo theo quyền; đủ hàng KPI cũ và số liệu execution hiện có.
2. Xem thanh tiền: đủ năm mục đã chi/được chi/phạt/giữ/từ chối. Các số chưa có nguồn hiển thị dấu gạch và thông báo chưa khả dụng, không phải số 0.
3. Xem biểu đồ tháng và lịch: có giá trị dự kiến từ execution thật; bấm tháng sau thì tháng hiển thị đổi.
4. Xem ba panel cần xử lý, lý do giữ, phân bố; đổi Hợp đồng → Mốc: phân bố quyết định báo chưa khả dụng.
5. Xem bảng hợp đồng: đủ 7 cột ở desktop; ở 390 px giữ 3 cột như bản cũ, mở chi tiết để xem phần còn lại.
6. Mở menu tác vụ: vẫn có CSV/PDF nhưng bị chặn vì chưa có audit xuất báo cáo. Làm mới tải lại cả dashboard và hộp việc.
7. Đăng xuất, vào `/dashboard`: chuyển đến đăng nhập. Với tài khoản thiếu `contracts:read`, không gọi executions và không hiện lịch/số hợp đồng.
8. Tắt audit rồi tải lại: thấy lỗi và nút Thử lại; không dùng số liệu giả.

Chạy kịch bản tự động cho từng ngôn ngữ:

```sh
pnpm screenshots --scenario docs/kich-ban/restore-dashboard-vi.scenario.json --out docs/bao-cao/restore-dashboard/anh/restored/vi
pnpm screenshots --scenario docs/kich-ban/restore-dashboard-en.scenario.json --out docs/bao-cao/restore-dashboard/anh/restored/en
```

Mỗi kịch bản chạy cả 1280×800 và 390×844. Có thể đặt `--url` để chọn stack.
Trong phiên không Docker, chạy `pnpm build`, sau đó `node src/features/dashboard/tools/visual-server.mjs` (cổng 5181) và thêm `--url http://127.0.0.1:5181` vào các lệnh trên. **Đây là kiểm giao diện trên fixture HTTP, không phải E2E backend.** Fixture chỉ ở công cụ test, không được import vào ứng dụng.

Đối chiếu bản cũ: dùng bản build sẵn và API cũ với bản sao dữ liệu ngoài repo nguồn, cổng 3018. `node docs/kich-ban/reference-screenshots.mjs --url http://127.0.0.1:3018 --scenario docs/kich-ban/restore-dashboard-reference.scenario.json --lang vi` (và `en`). Script adapter đọc công cụ nền và chỉ thay khoá token/onboarding của ứng dụng cũ, không sửa nguồn cũ.

Công cụ chụp cần bản sửa riêng `core/screenshots-visible-targets` → `base` (giữ tọa độ tab đang nhìn thấy, đo lại sau scroll). Trong phiên này chạy `pnpm --dir ../btl-frontend-screenshot-core screenshots` với đường dẫn scenario/output tuyệt đối. Không sửa scripts/ trong feature. Adapter tham chiếu có thể nhận `REFERENCE_SCREENSHOT_SCRIPT` trỏ tới script core. Kịch bản `restore-dashboard-guest-{vi,en}.scenario.json` kiểm chuyển hướng đăng nhập ở cả hai kích thước.
