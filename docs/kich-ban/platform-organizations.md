# Bảng Tổ chức (TV1)

Màn `/platform/organizations` của màn quản trị dùng chung. Gọi identity qua gateway:
`GET /resources/organizations`, `GET /resources/users?facets=organizationId`.

## Lỗi đã sửa

Bảng chỉ còn hai cột "Nguồn" và "Cập nhật". Nguyên nhân: màn lấy mô tả cột từ `GET /api/v1/resources`,
nhưng gateway chỉ định tuyến từng tài nguyên (`/resources/organizations`, `users`, `settings`) nên đường
dẫn đó trả `404 ROUTE_NOT_FOUND`; bảng Người dùng và Cấu hình cũng mất cột, mất tab và biểu mẫu thêm,
sửa trống.

Cách sửa ở web: khi và chỉ khi nhận `ROUTE_NOT_FOUND`, lấy mô tả của ba tài nguyên được định tuyến từ
hợp đồng dùng chung `packages/contracts/resources.json`; lỗi khác thì báo trên màn. Khi gateway định
tuyến thêm `/api/v1/resources` về identity (việc ở `btl-backend`), web tự dùng câu trả lời của API.

## Đối chiếu với màn cũ

| Cột | Màn cũ CodeCash | Bản này | Ghi chú |
| --- | --- | --- | --- |
| Tên, Mã, Loại tổ chức, Email, Mã số thuế | có | có | cùng định nghĩa trường |
| Địa chỉ | chỉ ở chi tiết (trường dài) | chỉ ở chi tiết | giữ nguyên |
| Nguồn, Cập nhật | có | có | |
| Ô đếm theo loại, tab tài nguyên | có | có | trước đó mất cùng mô tả cột |
| Tài khoản (số người dùng) | không | **thêm** | đếm bằng `facets` của `/resources/users`; cần `users:read`; không xuất tệp |
| Trạng thái | không | không thêm | tổ chức không có trường trạng thái ở API |

API còn trả `category`, `region` ở dữ liệu nạp sẵn nhưng hai trường này không nằm trong định nghĩa tài
nguyên và màn cũ không hiện, nên không thêm.

Cột "Tài khoản": người chỉ đọc được tài khoản của công ty mình thấy "—" ở tổ chức khác, không thấy số 0
giả.

Bản ghi nạp sẵn (`origin: SEED`) chỉ xem, đúng `managedOrigins`.

## Tài khoản

- `sysadmin@scw.vn`: thấy đủ cột và số tài khoản.
- `owner@novaan.vn`: không có `users:read`, không có cột "Tài khoản" (bước 10 của
  `permission-admin.md`).

## Các bước

1. Đăng nhập quản trị, mở `/platform/organizations`. **Mong đợi:** ba ô đếm theo loại; tab "Tổ chức",
   "Người dùng", "Cấu hình"; các cột nêu trên; Nova An có 3 tài khoản trên dữ liệu nạp sẵn.
2. Bấm ô "Nhà cung cấp". **Mong đợi:** chỉ còn Phú Minh.
3. Mở tab "Người dùng". **Mong đợi:** bảng đủ cột họ tên, email, chức danh, vai trò, tổ chức.
4. Mở tab "Cấu hình". **Mong đợi:** chưa có bản ghi thì hiện thông báo trống, không báo lỗi mô tả cột.

```bash
pnpm screenshots --scenario docs/kich-ban/platform-organizations.scenario.json
```

Ảnh: `docs/kich-ban/anh/platform-organizations*.png`. Kết quả 03/12/2026 trên stack compose riêng: đạt ở
1280 px và 390 px; ở 390 px hai màn không tràn ngang. Ở 1280 px bảng Tổ chức vẫn cuộn ngang để xem Mã số
thuế, Nguồn, Cập nhật.

Chưa chạy được màn cũ để chụp cạnh nhau; đối chiếu bằng mã
(`../codecash/apps/web/src/features/platform/ResourcePage.tsx`, `packages/contracts/resources.json`).
