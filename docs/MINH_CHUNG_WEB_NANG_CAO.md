# Yêu cầu Web nâng cao và minh chứng

Bảng này là chỉ mục đến hiện thực và kiểm thử của Smart Contract Workflow, theo lựa chọn
**React + Vite SPA và NestJS API**. Mỗi mục có đường dẫn để đọc hoặc chạy lại. Các màn nghiệp vụ
nằm trên `main`; các tệp nền nằm trong nhánh đang xem. Trạng thái tích hợp phải đối chiếu PR/CI.

## Tám nhóm kỹ thuật

| Nhóm                      | Hiện thực và lý do                                                                                                                                   | Nơi kiểm chứng                                                                                                                                                                                                                                                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                | `strict: true`; `useFilters<T>` giữ quan hệ khóa–giá trị bằng `T[K]`; utility types, type guards, lỗi đầu vào `unknown`; ngoại lệ `any` có lý do     | [tsconfig](../tsconfig.app.json), [useFilters](../packages/ui/src/hooks/useFilters.ts), [useAsync](../packages/ui/src/hooks/useAsync.ts), [contracts](../packages/contracts/src), [kiểm thử hook](../src/shared/lib/sharedHooks.test.tsx), [TYPE_SAFETY](TYPE_SAFETY.md)                                                                            |
| Tổ chức và React patterns | Feature folders; `useListQuery<T,P>`, `usePersistentDraft<T>`; `withPermission<P>` là HOC và `Can` nhận Render Props để thể hiện quyền theo ngữ cảnh | [useListQuery](../src/shared/lib/useListQuery.ts), [Can](../src/shared/auth/Can.tsx), [Can.test](../src/shared/auth/Can.test.tsx), [hook bản nháp trên main](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/main/src/features/contracts/hooks/usePersistentDraft.ts)                                                                     |
| State                     | Redux Toolkit giữ phiên toàn ứng dụng; TanStack Query giữ cache API; Context giữ tùy chọn giao diện và i18next quản lý ngôn ngữ                      | [sessionSlice](../src/shared/state/sessionSlice.ts), [kiểm thử reducer/thunk](../src/shared/state/sessionSlice.test.ts), [UI Context](../packages/ui/src/context/AppConfigContext.tsx), [i18n](../src/i18n/index.ts)                                                                                                                                |
| Hiệu năng                 | Lazy routes, phân trang danh sách, memoization có đo; báo cáo Lighthouse/Profiler ghi dữ liệu trước và sau ở một phiên bản cụ thể                    | [router](../src/router.tsx), [báo cáo P5 trên main](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/main/docs/bao-cao/P5_HIEU_NANG.md), [benchmark](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/main/src/features/perf/profiler.bench.test.tsx)                                                                             |
| Kiểm thử                  | Vitest + React Testing Library + MSW: hàm/reducer, tương tác và API bất đồng bộ; cổng độ phủ trong cấu hình/script của nhánh                         | [thiết lập test](../src/test), [Vite config](../vite.config.ts), [package.json](../package.json), [test phiên](../src/shared/state/sessionSlice.test.ts)                                                                                                                                                                                            |
| Xác thực và phân quyền    | Guard tuyến và HOC/Render Props cho UI; backend kiểm JWT, permission và phạm vi bản ghi ở tầng dữ liệu                                               | [Can](../src/shared/auth/Can.tsx), [navConfig](../src/shared/layout/navConfig.ts), [Identity](https://github.com/Tunhoclaptrinh/smart-contract-services-identity/blob/main/service/SERVICE.md), [quyền và kiểm thử backend](https://github.com/Tunhoclaptrinh/smart-contract-services/tree/main/packages/nest-common)                               |
| API và NestJS             | Controller/service qua DI; DTO, validation pipe; filter trả problem+json; kiểm tra quyền độc lập với giao diện                                       | [bootstrap](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/main/packages/nest-common/src/bootstrap.ts), [module nền](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/main/packages/nest-common/MODULES.md), [API từng service](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/main/docs/HE_THONG.md) |
| SPA                       | React Router; tải lười, trạng thái chờ, lỗi tuyến, 404 và tiêu đề theo trang                                                                         | [router](../src/router.tsx), [trang lỗi](../src/shared/pages), [AppPage](../src/shared/layout/AppPage.tsx)                                                                                                                                                                                                                                          |

Redux Toolkit đáp ứng phần state toàn cục của đề qua `createSlice` và `createAsyncThunk`.
TanStack Query bổ sung cache dữ liệu máy chủ; lựa chọn này được thể hiện trực tiếp trong code,
không cần chuyển toàn bộ cache sang Redux.

## Dữ liệu và luồng nghiệp vụ

Web gọi REST qua gateway; backend sở hữu dữ liệu và quyết định nghiệp vụ. Chassis NestJS có
adapter PostgreSQL dùng TypeORM trong nhánh `core/postgres-typeorm` của repo cha; việc đưa
adapter vào các service cần qua PR `base` và đồng bộ chassis. Xem
[PostgresStore](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/core/postgres-typeorm/packages/nest-common/src/postgres-store.ts)
và [kiểm thử PostgreSQL](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/core/postgres-typeorm/packages/nest-common/test/postgres.test.mjs).
Decision và các kho chuyên biệt được mô tả riêng trong `SERVICE.md` của repo tương ứng.

Luồng vượt CRUD có thể theo dõi qua các repo: hợp đồng → ký → thực hiện mốc → đánh giá →
phê duyệt/chi tiền → kiểm toán. [Bản đồ hệ thống](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/main/docs/HE_THONG.md)
liệt kê chủ dữ liệu, API và ranh giới gọi liên service; thư mục `src/features` trên `main` chứa
các màn tương ứng.

## Cách chạy lại

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm format:check
pnpm coverage --maxWorkers=2
pnpm build
```

[TYPE_SAFETY.md](TYPE_SAFETY.md) ghi phiên bản và kết quả kiểm tra bản tích hợp đã chạy ngày
09/12/2026: **109 tệp, 777 ca đạt**, độ phủ dòng **88,72%**. Đây là số liệu của bản ghép
với `main` tại `d6f159c`; cần chạy lại khi thay đổi mã. Báo cáo P5 ghi số liệu hiệu năng riêng
cho phiên bản đo của nó, không phải phép đo mới của mọi commit.

## Phạm vi hồ sơ nộp bài

Bảng chỉ mục kỹ thuật này hỗ trợ đối chiếu mã nguồn. Báo cáo PDF, video, tài khoản demo, seed,
ảnh mobile và kết quả thử luồng cần đi kèm hồ sơ nộp theo đề. Mỗi kết quả phải ghi rõ phiên bản,
môi trường, phạm vi đã chạy và phần còn hạn chế.
