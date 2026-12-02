## Tóm tắt

<!-- Màn hoặc tính năng, và vì sao. -->

## Nếu PR chuyển một màn từ CodeCash (bắt buộc, thiếu thì PR bị trả)

- [ ] Bảng đối chiếu `tệp cũ → tệp mới → khác gì → vì sao`, đủ mọi tệp của màn cũ.
- [ ] Danh sách chức năng của màn cũ, mỗi dòng ghi đã giữ hay lý do bỏ.
- [ ] Ảnh chụp cạnh nhau màn cũ và màn mới (1280 px và 390 px).
- [ ] Không bỏ cột, tab, bộ lọc, biểu đồ, panel, hành động; phần backend chưa có dữ liệu vẫn còn
      giao diện với trạng thái rỗng.
- [ ] Chỉ đổi: lời gọi API, tiền (`<Money>`), quyền, chữ (i18n vi và en), tên dự án.
- [ ] Kết quả `git diff --no-index --stat ../codecash/apps/web/src/features/<x> src/features/<x>`:

```text

```

## Kịch bản bấm test và ảnh (mọi tính năng mới hoặc cải thiện)

- [ ] `docs/kich-ban/<tên>.md` (tài khoản, dữ liệu, các bước kèm kết quả mong đợi, một đường lỗi hoặc
      bị chặn quyền) và `docs/kich-ban/<tên>.scenario.json` chạy được bằng `pnpm screenshots`.
- [ ] Ảnh vào `docs/kich-ban/anh/`.

## Kiểm tra

- [ ] `pnpm check` xanh.
- [ ] Đã làm lại các bước của kịch bản trên stack thật.
