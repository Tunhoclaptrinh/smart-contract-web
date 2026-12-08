# Smart Contract Workflow — Web

Ứng dụng web quản lý vòng đời hợp đồng: soạn thảo, ký, thực hiện mốc, phê duyệt, chi tiền và
kiểm toán. Đây là phần giao diện của BTL **Lập trình Web nâng cao**, kết nối hệ backend nhiều
service qua API Gateway.

React 19 · Vite · TypeScript strict · Ant Design 6 · Redux Toolkit · TanStack Query · Vitest.

- [Bảng yêu cầu và minh chứng kỹ thuật](docs/MINH_CHUNG_WEB_NANG_CAO.md).
- [Bản đồ các repo và ranh giới service](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/main/docs/HE_THONG.md).
- [Nguồn gốc, phạm vi kế thừa và phát triển](docs/NGUON_GOC.md).

## Mã nguồn và các nhánh

`main` chứa ứng dụng có các màn nghiệp vụ. `base` chứa phần nền dùng chung; nhánh
`core/…` được tích hợp vào `base` trước khi đồng bộ sang `main`. Bản nền có thể có ít màn và
ít kiểm thử hơn bản ứng dụng đầy đủ. [Quy trình nhánh](docs/QUY_TRINH_NHANH.md).

## Chạy và kiểm tra

Dùng Node.js theo [`.nvmrc`](.nvmrc), pnpm theo `packageManager` trong [package.json](package.json).

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Vite mặc định ở `http://127.0.0.1:5173`; `/api` chuyển đến gateway tại
`http://127.0.0.1:3000`. Có thể cấu hình `VITE_API_PROXY` theo [`.env.example`](.env.example).
Gateway và các service chạy từ repo backend, nhánh `main`; xem
[hướng dẫn hệ thống](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/main/docs/HE_THONG.md).
`pnpm dev` ở repo cha backend khởi động service mẫu, còn stack đầy đủ dùng cấu hình triển khai
trên `main`.

### Signing with the simulated device

On the signing screen, select a digital signing method and send the request. Open **Open simulated device** to confirm in a separate browser tab with the same assigned signer account. The contract tab polls for the result and advances when Signing records the signature.

## State and access

- Global client state: Redux Toolkit (`src/shared/state`), the session slice (`signInWithPassword`, `completeOAuthLogin`, `refreshSessionThunk`, `signOutSession`, selectors) behind `useSession()`, with cross-tab sign-out sync (`BroadcastChannel` + `storage` event) and single-flight 401 token refresh. Server data: TanStack Query.
- Authentication screens: `/login`, `/register`, `/auth/callback` (OAuth one-time code exchange / fragment cleanup + relative `returnTo` check), `/account` (active session & linked GitHub/Google providers).
- Access: route guard (`navConfig` route permissions), `withPermission` for screens, `<Can>` for parts of a screen; the API checks every call again.

## Layout

```
src/
  features/<area>/   one folder per business area (pages, components, hooks, lib, api)
  shared/            app shell: api client, auth, layout, ui helpers (<Money>, <MoneyInput>), lib
  i18n/, locales/    vi and en, one JSON per namespace
packages/
  ui/                base components, hooks and theme (ported from UniFlow via CodeCash)
  contracts/         types and resource/permission definitions the app reads
  api-client/        typed HTTP client
  config/            shared TypeScript config
```

```bash
pnpm check       # typecheck, lint, định dạng, kiểm thử có cổng độ phủ, build
pnpm coverage    # báo cáo coverage/ cho đúng bản mã đang checkout
pnpm check:base  # kiểm tra phạm vi sửa phần nền
```

Kiểm thử giao diện dùng React Testing Library và MSW để mô phỏng API, chạy độc lập với backend.
Kiểm thử tích hợp và kịch bản trình duyệt có phạm vi riêng; chúng được ghi trong tài liệu minh chứng.

## Các quyết định kỹ thuật

| Phần                          | Cách thực hiện                                                                           | Mã nguồn                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Phiên đăng nhập toàn ứng dụng | Redux Toolkit `createSlice`/`createAsyncThunk`; vòng đời đăng nhập, khôi phục, đăng xuất | [sessionSlice.ts](src/shared/state/sessionSlice.ts)                                             |
| Dữ liệu từ API                | TanStack Query quản lý cache và invalidation; màn gọi client HTTP dùng chung             | [useListQuery.ts](src/shared/lib/useListQuery.ts)                                               |
| Giao diện và ngôn ngữ         | Context cho cấu hình giao diện; i18next cho vi/en                                        | [AppConfigContext.tsx](packages/ui/src/context/AppConfigContext.tsx), [i18n](src/i18n/index.ts) |
| Quyền                         | Guard tuyến, HOC và Render Props cho giao diện; API kiểm tra quyền và phạm vi bản ghi    | [Can.tsx](src/shared/auth/Can.tsx)                                                              |
| Danh sách và form             | Generic theo kiểu bản ghi, hook dùng lại, phân trang và cột có kiểu                      | [UI](packages/ui/src), [contracts](packages/contracts/src)                                      |

## Cấu trúc

```text
src/features/<area>/  màn nghiệp vụ, API, hook, logic và kiểm thử theo chức năng
src/shared/          phiên, phân quyền, layout, tiện ích và UI của ứng dụng
src/i18n/, locales/  bản dịch vi/en
packages/ui/         bộ thành phần, hook, theme dùng chung
packages/contracts/  kiểu dữ liệu, luật trường, tiền và định nghĩa tài nguyên
packages/api-client/ tầng HTTP có kiểu
packages/config/     cấu hình TypeScript dùng chung
```

[CLAUDE.md](CLAUDE.md) và [AGENTS.md](AGENTS.md) hướng dẫn đóng góp và phạm vi sửa mã.
Tài liệu thiết kế khởi tạo và đối chiếu nguồn được giữ tại [docs/PHAN_TICH.md](docs/PHAN_TICH.md),
[docs/DOI_CHIEU_CODECASH.md](docs/DOI_CHIEU_CODECASH.md); lịch sử thay đổi ở [CHANGELOG.md](CHANGELOG.md).

## Triển khai Vercel Hobby

Xem [hướng dẫn Vercel](docs/hosting/VERCEL.md). Cấu hình API cùng origin qua rewrite tới
gateway HTTPS; không đặt database URL hoặc khóa riêng vào biến `VITE_*`.
