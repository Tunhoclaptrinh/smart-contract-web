# Quản trị phân quyền (TV1)

Màn `/platform/permissions`. Quyền vào màn: `administration:update` (mặc định chỉ `SYSTEM_ADMIN`).
Gọi identity: `GET /permissions/matrix`, `/permissions/matrix/history`,
`PUT /permissions/matrix/{role}/{permissionKey}`, `POST /permissions/matrix/reset`. Thiết kế màn:
`docs/PHAN_QUYEN.md`.

## Tài khoản

Đăng nhập demo:

- `sysadmin@scw.vn` (quản trị hệ thống): chạy kịch bản chính.
- `owner@novaan.vn` (chủ hợp đồng): kịch bản bị chặn.

## Chuẩn bị

1. Trong `btl-backend`: `docker compose up --build --wait -d`. Trong `btl-frontend`: `pnpm dev`.
2. Ma trận ở mặc định: ô **Nhà cung cấp · Xem hợp đồng** là "Của mình". Nếu khác, bấm "Khôi phục
   mặc định" trước.

Kịch bản **ghi dữ liệu** (đổi một ô rồi khôi phục mặc định, tăng số phiên bản ma trận): chạy trên stack
thử, không chạy trên stack người khác đang dùng. Nếu một bước hỏng giữa chừng, đăng nhập quản trị và
bấm "Khôi phục mặc định".

## Kịch bản chính (quản trị hệ thống)

1. Mở `/platform/permissions`. **Mong đợi:** bố cục như ma trận CodeCash: ô thống kê số quyền của
   từng vai trò, tab theo phân hệ, ô tìm, bộ lọc, xuất; bảng quyền theo hàng (tên kèm mã), vai trò theo
   cột, mỗi ô một danh sách chọn phạm vi có màu, cột số người đang giữ quyền, nút xem chi tiết; nhãn
   "Phiên bản N" cạnh tiêu đề; nút "Khôi phục mặc định"; mục "Lịch sử thay đổi" bên dưới.
2. Bấm tab "Hợp đồng". **Mong đợi:** chỉ còn các quyền hợp đồng.
3. Mở ô "Nhà cung cấp · Xem hợp đồng". **Mong đợi:** danh sách "Không cấp", "Của mình", "Được giao",
   "Trong tổ chức" đọc được đủ chữ, kể cả trên điện thoại; không có "Toàn hệ thống" (vượt giới hạn của
   vai trò).
4. Chọn "Không cấp". **Mong đợi:** hộp "Xác nhận thay đổi phạm vi" ghi vai trò, quyền, "Của mình →
   Không cấp"; nút "Lưu thay đổi" khoá khi chưa nhập lý do.
5. Nhập lý do, bấm "Lưu thay đổi". **Mong đợi:** hộp đóng, ô thành "Không cấp".
6. Tải lại trang. **Mong đợi:** ô vẫn "Không cấp" (đọc từ máy chủ).
7. Xuống "Lịch sử thay đổi". **Mong đợi:** dòng mới nhất có phiên bản, thời gian dạng
   `ngày/tháng/năm giờ:phút`, **họ tên** người đổi kèm vai trò, thay đổi và lý do vừa nhập.
8. Bấm "Khôi phục mặc định" → "Tiếp tục xác nhận", nhập lý do, bấm "Lưu thay đổi". **Mong đợi:** ô trở
   lại "Của mình".

## Kịch bản bị chặn (không phải quản trị hệ thống)

9. Đăng nhập `owner@novaan.vn`, mở `/platform/permissions`. **Mong đợi:** màn "Bạn không có quyền mở
   màn này"; không có ma trận, lịch sử hay nút khôi phục.
10. Mở `/platform/organizations`. **Mong đợi:** thấy danh sách tổ chức nhưng menu không có "Ma trận
    phân quyền" và bảng không có cột "Tài khoản" (không có `users:read`).

Việc API từ chối người không phải quản trị (403), bảo vệ quản trị cuối, xung đột phiên bản được kiểm
bằng `node scripts/check-permission-admin.mjs` trong `btl-backend`.

## Chạy tự động và ảnh

```bash
pnpm screenshots --scenario docs/kich-ban/permission-admin.scenario.json
pnpm screenshots --scenario docs/kich-ban/permission-admin-blocked.scenario.json
```

Web chạy ở cổng khác 5173 thì thêm `--url http://127.0.0.1:<cổng>`. Ảnh 1280 px và 390 px nằm ở
`docs/kich-ban/anh/permission-admin*.png`.

## Kết quả ngày 03/12/2026

Chạy trên stack compose riêng (gateway cổng 3010, web cổng 5174): cả hai kịch bản đạt ở hai khổ màn;
`check-permission-admin.mjs` 12/12 `PASS`.

Lỗi giao diện phát hiện khi chạy, đã sửa trong màn:

| Lỗi | Sửa |
| --- | --- |
| Ở 390 px cột "Quyền" ghim rộng 240 px che gần hết các cột vai trò, không đọc trọn ô nào | màn hẹp: cột ghim 132 px, cột vai trò 156 px |
| Danh sách chọn phạm vi bị cắt chữ khi ô hẹp ("Trong tổ ch…") | danh sách rộng theo lựa chọn dài nhất |
| Lịch sử ghi mã tài khoản (`u-sysadmin`) thay vì tên | tra họ tên bằng một lời gọi `/resources/users`; không có `users:read` thì giữ mã |
| Thời gian ở lịch sử định dạng khác các bảng còn lại | dùng `formatDateTime` chung |

Còn lại, ngoài phạm vi màn (phần nền): khi bị chặn ở route, màn "không có quyền" thay cả khung ứng
dụng nên trên điện thoại không có menu để quay lại (`src/shared/auth/RequireAuth.tsx`).
