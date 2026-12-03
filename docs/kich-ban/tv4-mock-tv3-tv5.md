# TV4 — Bấm thử dữ liệu mẫu của TV3 và TV5

Dùng bản mock tại [http://127.0.0.1:5184/login](http://127.0.0.1:5184/login).
Chọn **Tài khoản demo** rồi chọn **Tài khoản mock TV4** (`finance-mock@tv4.test`).

1. Mở [Quyết định của mốc mẫu](http://127.0.0.1:5184/contracts/c-1/milestones/1/decision).
   Thấy nhãn bản mock, quyết định RELEASE, bộ luật `R_GOODS_STD` và giá trị được chi 1.250.500.001 ₫.
2. Mở vết quyết định để xem luật được chọn và các biến mẫu. Các khoản tiền lấy từ hồ sơ fixture.
3. Ở khung hợp đồng, chọn **Tải tệp gốc** để tải `TV3-hop-dong-mau.pdf`. Trên mobile, mở
   **Xem hợp đồng** trước. PDF có nhãn tài liệu mẫu.
4. Ở khối **Lệnh chi**, bấm đường dẫn mở chi tiết. Lệnh `mock-payment-001` ở trạng thái **Đã lập**.
   Số tiền và mã băm quyết định khớp mẫu trên màn Quyết định. Thử nhấn gửi lại để thấy thao tác bị khóa.

Các khối **Việc cần xử lý** và **Đề nghị nghiệm thu** thuộc execution nên bản mock này vẫn hiển thị
trạng thái hiện có của phần đó. Bản mock phục vụ đọc dữ liệu ký, tệp, kết quả chấm và lệnh chi.
Các yêu cầu ghi nghiệp vụ trên cổng mock trả `FIXTURE_READ_ONLY`. Dùng cổng 5183 cho hợp đồng thực.

## Chạy lại trên Windows

Trong worktree frontend, mở hai terminal.

```powershell
$env:TV4_DEPENDENCY_FIXTURES = '1'
$env:VISUAL_PORT = '5182'
node src/features/milestones/tools/visual-server.mjs
```

```powershell
$env:VITE_TV4_DEPENDENCY_FIXTURES = '1'
$env:VITE_API_PROXY = 'http://127.0.0.1:5182'
pnpm.cmd exec vite --host 127.0.0.1 --port 5184 --strictPort
```

Để chạy kiểm tra hiển thị ở 1280 px và 390 px:

```powershell
pnpm.cmd screenshots --url http://127.0.0.1:5184 --scenario docs/kich-ban/tv4-mock-tv3-tv5.scenario.json
```
