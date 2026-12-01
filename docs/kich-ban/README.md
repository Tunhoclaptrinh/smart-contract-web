# Kịch bản bấm test và ảnh chụp tự động

Mỗi tính năng hoặc cải thiện mới phải có kịch bản bấm test và ảnh chụp. Công cụ: `pnpm screenshots`.

## Chuẩn bị

1. Backend chạy: `RABBITMQ_UI_PORT=25680 docker compose up -d` trong `btl-backend`.
2. Web chạy: `pnpm dev` (cổng 5173). Dùng địa chỉ `127.0.0.1`.
3. Cần Google Chrome (`google-chrome`); đổi bằng biến `CHROME_BIN`.
4. Công cụ đăng nhập bằng tài khoản demo qua `/auth/demo-login`, không cần mật khẩu.

## Hai cách chạy

Chụp mọi route trong `docs/kich-ban/routes.json`, ở 1280 px và 390 px:

```bash
pnpm screenshots
```

Chạy kịch bản của một tính năng, hoặc tất cả kịch bản:

```bash
pnpm screenshots --scenario docs/kich-ban/contracts-list.scenario.json
pnpm screenshots --scenario all
```

Tuỳ chọn: `--url` (mặc định `http://127.0.0.1:5173`), `--viewport 1280x800,390x844`,
`--lang vi|en` (mặc định `vi`), `--login <email>` (mặc định `owner@novaan.vn`),
`--out <thư mục>` (mặc định `docs/kich-ban/anh`).

Ảnh lưu ở `docs/kich-ban/anh/`; kết quả từng bước ở `screenshots-report.json` cùng thư mục. Lệnh thoát
với mã 1 khi một bước hỏng hoặc (ở 390 px) trang tràn ngang hay hiện màn lỗi, nên chạy được như một
phép kiểm lặp lại.

## Viết một kịch bản

Tệp `docs/kich-ban/<tên>.scenario.json`:

```json
{
  "name": "contracts-list",
  "login": "owner@novaan.vn",
  "lang": "en",
  "viewports": ["1280x800", "390x844"],
  "steps": [
    { "goto": "/contracts" },
    { "expectText": "Draft a contract" },
    { "screenshot": "list" },
    { "click": "text=Draft" },
    { "type": { "into": "placeholder=Search", "text": "B010" } },
    { "press": "Enter" },
    { "expectNoText": "Unable to display this page" },
    { "screenshot": "search" }
  ]
}
```

Các bước: `goto`, `click`, `type` (`into` và `text`), `press` (`Enter`, `Tab`, `Escape`), `waitFor`,
`expectText`, `expectNoText`, `screenshot`, `wait` (mili giây). `login: null` để chạy không đăng nhập.

Chọn phần tử bằng `css=...` (mặc định), `text=chữ hiển thị`, `placeholder=...`, `label=...`.

Ảnh tên `<kịch bản>-<độ rộng>-<số bước>-<tên>.png`; bước hỏng lưu thêm `...-FAIL.png`.

## Kịch bản viết cho người đọc

Ngoài tệp JSON chạy tự động, mỗi tính năng có `docs/kich-ban/<tên>.md` mô tả bằng lời:
tài khoản dùng, dữ liệu cần có, các bước đánh số kèm kết quả mong đợi sau mỗi bước, và ít nhất một
đường lỗi hoặc bị chặn quyền. Dán nội dung đó vào mô tả PR. Người duyệt chạy lại đúng các bước.

## Lưu ý

- Công cụ đọc dữ liệu thật của stack đang chạy; bước nào ghi dữ liệu (tạo hợp đồng, ký) thì dùng hợp
  đồng tạo mới, không dùng hợp đồng của người khác.
- Token demo sống ngắn. Kịch bản dài thì chia nhỏ, đừng dựa vào phiên kéo dài hàng chục phút.
- `pnpm test:mobile` vẫn còn: bản chạy trên API giả để kiểm 390 px, không cần backend.
