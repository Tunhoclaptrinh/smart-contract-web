# Hồ sơ tổ chức của phiên đăng nhập

Route `/platform/organization-profile`, menu “Hồ sơ tổ chức”, quyền `organizations:read`. Trang chỉ xem, không sửa backend và không có tham số chọn tổ chức khác. Mã tổ chức lấy từ session, không lấy từ URL.

## Bảng đối chiếu

Không tìm thấy màn OrganizationProfile tương ứng trong `../codecash/apps/web/src/`. Dùng mẫu `ResourcePage` như yêu cầu: AppPage → PageContainer; bảng Descriptions bordered, size small, một cột trên màn hẹp/hai cột trên màn rộng như phần DetailModal hiện có. Không đổi packages/ui hoặc CSS nền.

| Nguồn / tệp mới | Cách dùng | Vì sao |
| --- | --- | --- |
| `ResourcePage.tsx`, `@scw/ui` DetailModal → `OrganizationProfilePage.tsx` | Giữ khung trang và kiểu bảng thông tin hiện hành; không tạo form chỉnh sửa | Không có màn cũ riêng để chép |
| Identity OpenAPI phần mô tả CRUD chassis, `resources.json` → `organizationProfile.api.ts` | GET `/resources/organizations/{id}`, kiểu name/kind/updatedAt | Chỉ dùng endpoint và trường đã có |
| `lib/useAccountCounts.ts` | Dùng lại nguyên hook facet `/resources/users?limit=1&facets=organizationId` khi có users:read | Không tải toàn bộ danh sách hoặc tự đặt số tài khoản |
| `src/router.tsx`, `navConfig.ts` | Một route lazy, mục con trong nhóm quản trị và quyền organizations:read; HOC kiểm lại | Không cấp quyền theo tên vai trò |
| `src/locales/{vi,en}/platform.json` | Hai khoá title/noOrganization, dùng lại nhãn trường/loại/ngày/403/thử lại có sẵn | Hai ngôn ngữ cùng khoá |
| `OrganizationProfilePage.test.tsx` | renderWithApp + MSW, 9 ca | Route/menu, dữ liệu, scope, quyền, trường thiếu, 403, 503 và tiếng Anh |

## Trường hiển thị và giới hạn

- Tên, loại: từ organizations resource; nhãn loại dùng options.kind hiện có.
- Ngày cập nhật: metadata updatedAt, định dạng chung. API thiếu giá trị thì không hiện hàng đó.
- Số tài khoản: facet organizationId khi có users:read và dữ liệu facet đã về. Chưa có facet/lỗi/thiếu quyền thì không hiện hàng, không điền 0 giả.
- **Không hiện trạng thái tổ chức**: resources.json của identity không khai báo status/active cho organizations. Không lấy trạng thái người dùng thay trạng thái tổ chức.
- Nếu upstream trả nhầm id tổ chức khác, trang không hiển thị bản ghi đó. 403 hiện khung thiếu quyền; 404 hiện khung không có dữ liệu; 503 có nút thử lại. Đây là lớp giao diện, service vẫn phải kiểm BR-A01.

## Kịch bản bấm trên hệ thống thật

1. Chạy stack riêng scwb/gateway 3010 và web 5174 theo hướng dẫn TV1. Đăng nhập quản trị công ty demo `admin@novaan.vn` (mật khẩu seed `Passw0rd!`).
2. Mở nhóm quản trị trong menu; trên 390 px bấm nút mở điều hướng trước. Chọn “Hồ sơ tổ chức”.
3. Mong đợi tên và loại của tổ chức trong phiên; ngày cập nhật khi API có; số tài khoản chỉ khi được đọc users. Không có trường trạng thái dựng thêm, không có nút sửa/xoá.
4. Sửa URL thêm `?organizationId=OTHER`. Mong đợi vẫn đọc tổ chức của phiên; không đổi thành mã trên URL.
5. Tài khoản thiếu organizations:read: mục menu không hiện; gõ thẳng URL thấy khung cấm.
6. Khi GET lỗi 503, bấm “Thử lại”; khi API trở lại, thông tin xuất hiện. Không dùng bước này để giả kết quả backend đã chạy.
7. Chuyển sang English, kiểm “Organization profile”, Name, Kind và ngày theo locale. Kiểm 1280×800 và 390×844.

Kịch bản tự động dùng nhãn ổn định, không phụ thuộc tên tổ chức trong Data Pack:

```bash
pnpm screenshots --url http://127.0.0.1:5174 --scenario docs/kich-ban/organization-profile-vi.scenario.json
pnpm screenshots --url http://127.0.0.1:5174 --scenario docs/kich-ban/organization-profile-en.scenario.json
```

## Bằng chứng phiên 03/12/2026

Nhánh `feat/platform-organization-profile` từ origin/main `43342e6`, độc lập với `feat/rbac-coverage`. Chạy test local/MSW; không chạy stack thật vì phiên thiếu Docker. Ảnh của phiên được chụp từ production build với HTTP API giả lập nhỏ trong thư mục tạm, cùng dữ liệu viết tay như unit test (“Tổ chức minh hoạ”, 7 tài khoản). Đây là bằng chứng giao diện, **không phải** bằng chứng kết nối identity/gateway thật. Server/bộ giả lập không đưa vào sản phẩm hay commit; không dùng Data Pack.

Hai nhánh web cần được kiểm khi ghép: menu hồ sơ là một điểm đến mới; bộ RBAC kiểm nó khi route có mặt. Không sửa phần nền để làm test qua.

## Kết quả kiểm tra

| Lệnh / phạm vi | Kết quả |
| --- | --- |
| `pnpm test src/features/platform/OrganizationProfilePage.test.tsx` | 9 đạt |
| `pnpm check` | Typecheck, lint, format, coverage, build xanh; 78 tệp, 489 test đạt |
| Coverage (tập logic đã cấu hình) | Dòng 88,63%; câu lệnh 87,55%; nhánh 80,45%; hàm 92,80%; ngưỡng CLI 65% |
| `pnpm check:base` | Exit 0; không sửa tệp nền ngoài navConfig được phép |
| `pnpm check:budget` | Đạt; entry JS 79,80 KiB gzip; vendor-antd 370,42 KiB gzip, không nâng trần |
| Hai lệnh `pnpm screenshots` ở trên, với `--url` trỏ server kiểm thử tạm và `CHROME_BIN` của phiên | 2 ngôn ngữ × 2 kích thước, cả 4 lượt đạt |
| Ghép riêng mã hai nhánh trong worktree tạm | TypeScript, ESLint, Prettier đạt; 39 test RBAC + hồ sơ đạt |

Ảnh kiểm thử, đã xem lại bố cục:

- [Tiếng Việt 1280](anh/organization-profile-vi-1280-05-ho-so.png), [390](anh/organization-profile-vi-390-05-ho-so.png).
- [English 1280](anh/organization-profile-en-1280-05-profile.png), [390](anh/organization-profile-en-390-05-profile.png).

Nhánh hồ sơ chỉ có 9 ca mới, không chứa 30 ca RBAC của nhánh song song; vì vậy tổng standalone là 489, còn nhánh RBAC standalone là 510. Hai con số không phải mất test. Khi ghép mã hai nhánh, nhóm kiểm riêng 39 ca giao nhau để xác nhận trang/menu mới vẫn được bảng quyền bao phủ. Không commit trạng thái ghép thử.
