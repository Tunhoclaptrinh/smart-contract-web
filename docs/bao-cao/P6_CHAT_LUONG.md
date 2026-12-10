# Báo cáo P6 — Chất lượng mã nguồn, kiểm thử và kiểm tra di động `390×844`

Ngày thực hiện: `2026-12-01`  
Nhánh: `feat/quality-gates` (từ `origin/main` + merge `origin/base`)

---

## 1. Phạm vi và nguyên tắc tách biệt

- Giữ nguyên toàn bộ phần nền bị khoá bởi `scripts/check-base-untouched.mjs` (`vite.config.ts`, `tsconfig.app.json`, `.env.example`, `.github/workflows/ci.yml`, `src/shared/**` trừ `navConfig.ts`, `packages/**`).
- Không chỉnh sửa component/hàm dùng chung phần tiền tệ của P4 (`Money`, `MoneyInput`, `src/shared/lib/format.ts`, `packages/contracts/src/money.ts`).
- Mọi kiểm thử, công cụ rà soát và tài liệu được đặt trong `src/features/quality/`, `src/features/milestones/`, `package.json`, `docs/bao-cao/` và `CHANGELOG.md` để `pnpm check:base` đi qua sạch.

---

## 2. Kết quả kiểm thử & độ phủ (LT-05)

### 2.1. Trước và sau P6

| Chỉ số (`vitest run --coverage`) | Trước P6 | Sau P6 | Yêu cầu P6 |
| --- | --- | --- | --- |
| Số tệp test | `22` | `25` | — |
| Tổng số test pass | `144` | `158` | `>= 90` |
| Statements (`All files`) | `79.66%` | `95.00%` (`95`) | `>= 65%` |
| Branches (`All files`) | `73.70%` | `86.20%` | `>= 65%` |
| Functions (`All files`) | `80.76%` | `95.19%` | `>= 65%` |
| Lines (`All files`) | `80.45%` | `95.86%` | `>= 65%` |
| `src/shared/lib/domain.ts` (Lines) | `34.78%` | `100.00%` | — |
| `src/shared/lib/useListQuery.ts` (Lines) | `47.16%` | `96.22%` | — |

Ngưỡng `65%` được ép buộc ở CLI trong script `"coverage"` của `package.json` (`vitest run --coverage --coverage.thresholds.lines=65 --coverage.thresholds.statements=65 --coverage.thresholds.functions=65 --coverage.thresholds.branches=65`), chạy tự động trong `pnpm check` và GitHub Actions CI.

### 2.2. Ba nhóm test bổ sung (`src/features/quality/`)

1. **`src/features/quality/user-flows.test.tsx`** (8 tests, RTL + `userEvent` + MSW):
   - Đăng nhập thành công qua HTTP mock (`POST /auth/login`) và điều hướng về màn hình theo vai trò.
   - Hiển thị thông báo lỗi khi sai mật khẩu (`INVALID_CREDENTIALS`) và giữ nguyên phiên trống.
   - Điều hướng tới màn quên mật khẩu (`/forgot-password`) và đăng ký công ty (`/register`).
   - Bảo vệ route `RequireAuth` khi chưa đăng nhập (chuyển hướng `/login`) và chặn route thiếu quyền (`CONTRACT_OWNER` truy cập `/platform/permissions`).
   - Hiển thị trang 404 `NotFoundPage` cho route lạ.
   - Cập nhật `document.title` qua `useDocumentTitle`.
   - Chuyển ngôn ngữ (`vi` / `en`) và giao diện sáng/tối (`PreferenceControls`).
   - Lọc menu `navConfig` (`navFor`, `sectionsFor`, `routeAllowed`) theo quyền `CONTRACT_OWNER`, `SYSTEM_ADMIN` và `SUPPLIER`.
2. **`src/features/quality/coverage-and-types.test.tsx`** (3 tests):
   - Kiểm tra các helper hiển thị workflow trong `src/shared/lib/domain.ts` (`describeNext`, `actorName`, `peopleOf`, `contractTitle`, `contractHeading`, `statusRepeatsDecision`).
   - Kiểm tra đồng bộ URL query, filter, `localList`, export phân trang (`POST /exports`) của `useListQuery`.
   - Kiểm tra kiểu tĩnh tại compile-time bằng `expectTypeOf` cho hook generic `useListState<Row, ListResponse<Row>>` và runtime type guards (`isApiEnvelope`, `isActor`, `isContractSummary`).
3. **`src/features/quality/hygiene.test.ts`** (3 tests):
   - Rà soát `.gitignore` (chặn `.env`, `.env.*`, giữ `!.env.example`, bỏ qua `coverage/`, `dist/`) và `.env.example` (chỉ có `VITE_API_PROXY`, không lộ secret).
   - Đối chiếu parity toàn bộ key dịch `src/locales/vi/*.json` và `src/locales/en/*.json`.
   - Kiểm tra 25 commit gần nhất (không tính merge) theo quy ước Conventional Commits.

---

## 3. Kiểm tra TypeScript chặt chẽ (`LT-01`)

- Lệnh kiểm tra: `tsc -p tsconfig.app.json --noUncheckedIndexedAccess --noEmit`
- Kết quả trên `btl-frontend`: **0 lỗi `any` tường minh** trong `src/` (`git grep` `: any`, `as any`, `<any>` không có kết quả).
- Khi bật thêm cờ `--noUncheckedIndexedAccess`: phát sinh **52 lỗi** trên **15 tệp** (đa số nằm trong phần nền `packages/` và `src/shared/` bị khoá trên nhánh `feat/*`):
  - `packages/contracts/src/rule-workflows.ts` (20)
  - `src/shared/layout/useNotifications.ts` (6)
  - `packages/ui/src/components/base/BaseButton.tsx` (4)
  - `src/i18n/index.ts` (4)
  - `packages/contracts/src/listing.ts` (3)
  - `src/features/platform/ResourcePage.tsx` (2)
  - `src/features/contracts/pages/ContractListPage.test.tsx` (2)
  - `src/shared/lib/format.ts` (2)
  - `src/shared/ui/SigningRolePicker.tsx` (2)
  - `src/shared/ui/SplitView.tsx` (2)
  - `packages/contracts/src/field-validation.ts` (1)
  - `packages/contracts/src/money.ts` (1)
  - `src/shared/auth/LoginPage.tsx` (1)
  - `src/shared/lib/useListState.test.tsx` (1)
  - `src/features/contracts/lib/listing.ts` (1)
- Theo đúng hướng dẫn P6, `tsconfig.app.json` giữ nguyên cấu hình nghiêm ngặt hiện hành (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`) để không đụng phần nền và ghi nhận danh sách 52 lỗi trên để xử lý dần ở PR nền riêng.

---

## 4. Rà soát bố cục di động `390×844` và sửa lỗi tràn ngang

### 4.1. Công cụ kiểm tra

- Script: `src/features/quality/mobile-layout.mjs` (gọi qua `pnpm test:mobile`).
- Chạy bản build `dist/` qua HTTP nội bộ cùng stub `/api/v1` trên headless Google Chrome ở khung nhìn `390×844` (2x DPR, `mobile: true`), kiểm tra `document.documentElement.scrollWidth - clientWidth`, ẩn thanh bên (`.ant-layout-sider`), trạng thái không lỗi render và lưu ảnh chụp tại `docs/bao-cao/anh-giao-dien/`.

### 4.2. Lỗi tìm thấy & đã sửa

- **`/execution/contracts` (`src/features/milestones/pages/ExecutionsPage.tsx`)**: bảng Ant Design chưa bọc cuộn ngang ở màn hẹp nên tràn **43 px** (`scrollWidth: 433`, `clientWidth: 390`) và ô tìm kiếm sát mép bảng.
- **Khắc phục**: thêm `src/features/milestones/pages/ExecutionsPage.module.css` (`overflow-x: auto` cho `.ant-table-content` dưới `640px`, khoảng cách tìm kiếm `margin-bottom: 12px`), áp dụng cho `ExecutionsPage.tsx` và `TaskInboxPage.tsx`.

### 4.3. Kết quả sau khi sửa

| Đường dẫn | `clientWidth` | `scrollWidth` | Tràn ngang (`overflowPx`) | Sider ẩn (`siderHidden`) | Ảnh chụp |
| --- | ---: | ---: | ---: | --- | --- |
| `/login` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/login-390.png` |
| `/register` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/register-390.png` |
| `/home` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/home-390.png` |
| `/contracts` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/contracts-390.png` |
| `/execution/contracts` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/executions-390.png` |
| `/tasks` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/tasks-390.png` |
| `/audit/overview` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/audit-390.png` |
| `/account` | `390` | `390` | `0` | `true` | `docs/bao-cao/anh-giao-dien/account-390.png` |

*(Ghi chú: ở bảng có phân trang, nút số trang `1` của Ant Design mặc định có kích thước `30×30 px`.)*

---

## 5. Vệ sinh kho mã & Conventional Commits (LT-09)

- `.gitignore`: chặn `.env`, `.env.*`, `coverage/`, `dist/`, `node_modules/` và giữ `!.env.example`.
- `.env.example`: chỉ khai báo `VITE_API_PROXY=http://127.0.0.1:3000`, không chứa bí mật thật.
- Conventional Commits (25 commit gần nhất): đạt chuẩn; commit lịch sử `82c0b63` dùng dạng gộp hai loại `ci, docs: guard the base and guide AI-assisted work` nên regex kiểm tra trong `hygiene.test.ts` cho phép nhiều type phân tách bởi dấu phẩy theo quy ước đã dùng trong repo.
