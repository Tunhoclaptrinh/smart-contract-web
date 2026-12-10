# Điểm vào luồng ký và xác minh

Web và gateway phải chạy; tài khoản demo `owner@novaan.vn` được bật. Không cần tạo sẵn hợp đồng để chạy scenario này.

```powershell
corepack pnpm screenshots --scenario docs/kich-ban/signing-entry.scenario.json --url http://127.0.0.1:5176 --out docs/kich-ban/anh/signing-entry
```

1. Mở `/signing`: xem danh sách phiên từ backend, có nút tạo phiên khi có quyền ký.
2. Mở `/signing/new`: bảng chỉ liệt kê hợp đồng `AGREED`. Chưa xác nhận hai bên thì không xuất hiện.
3. Để trống mã và bấm đặt vị trí: thông báo yêu cầu nhập mã; không chuyển trang hoặc tạo phiên.
4. Mở `/public/verify`: có ô nhập SHA-256; chỉ bật kiểm tra khi nhập đúng định dạng. Không yêu cầu tài khoản có quyền ký cho trang công khai.

Kịch bản kiểm tra ở 1280 và 390 px. Bộ Chrome đầy đủ tại `src/features/signing/test/browser-signing.mjs` dùng hợp đồng do `seed-browser.mjs` tạo để kiểm tra PDF thật, đặt vị trí, ký hai lượt và xác minh. Lệnh seed tạo dữ liệu thử nghiệm mới qua API và hai tài khoản demo; không chạy trên hệ thống sản xuất.

```powershell
$env:TV3_WEB_URL = "http://127.0.0.1:5176"
$env:TV3_API_URL = "http://127.0.0.1:3400/api/v1"
$env:TV3_BROWSER_DATA_DIR = "D:\btl\.local-backups\signing-integrated-browser"
node src/features/signing/test/seed-browser.mjs
node src/features/signing/test/browser-signing.mjs
```

Tài liệu cho luồng soạn, phân công và thống nhất hai bên giữ tại `signing-flow.md`. Các scenario của PR #47 được giữ nguyên; scenario mới này bổ sung điểm vào và kiểm tra mã hợp đồng bắt buộc.
