## Tóm tắt

<!-- Màn hoặc tính năng, và vì sao. -->

## Nếu PR thêm hoặc đổi một màn

- [ ] Danh sách chức năng của màn (khu vực, cột, tab, bộ lọc, hành động) và API nó gọi.
- [ ] Ảnh chụp màn (1280 px và 390 px).
- [ ] Phần backend chưa có dữ liệu vẫn còn giao diện với trạng thái rỗng.
- [ ] Tiền qua `<Money>`, quyền qua `withPermission` / `<Can>`, chữ qua i18n (vi và en).

## Kịch bản bấm test và ảnh (mọi tính năng mới hoặc cải thiện)

- [ ] `docs/kich-ban/<tên>.md` (tài khoản, dữ liệu, các bước kèm kết quả mong đợi, một đường lỗi hoặc
      bị chặn quyền) và `docs/kich-ban/<tên>.scenario.json` chạy được bằng `pnpm screenshots`.
- [ ] Ảnh vào `docs/kich-ban/anh/`.

## Kiểm tra

- [ ] `pnpm check` xanh.
- [ ] Đã làm lại các bước của kịch bản trên stack thật.
