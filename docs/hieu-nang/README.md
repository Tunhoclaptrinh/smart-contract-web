# Báo cáo đo lường hiệu năng web (P5)

> Lưu ý: Tệp `truoc/` và `sau/` chứa số liệu đo thực tế từ production preview (`vite preview :4173` trỏ qua proxy tới gateway Docker Compose `:3000`) trên cùng bộ dữ liệu mẫu (14 hợp đồng demo + 100 hợp đồng DataPack, 12 hợp đồng đang thực hiện) và bộ test React `<Profiler>` 1.000 dòng. Phần nền (`core/perf-base`) tách vendor chunk, preload font chữ chính, lazy-load `NotificationDrawer`, prefetch route khi hover menu và kiểm soát ngân sách bundle trong CI; nhánh nghiệp vụ (`feat/perf-measured`) lazy-load `/login` + `AppLayout`, lọc mốc bất đồng bộ (`useDeferredValue` + `startTransition`), sửa CLS màn chi tiết thực hiện và memo hoá các cột/tab bảng.

## 1. Kiến trúc tối ưu tải trang và phân tách gói

```mermaid
flowchart LR
  Browser["Trình duyệt mở /login hoặc tuyến bất kỳ"] --> HTML["index.html + preload Plus Jakarta Sans (latin, vietnamese)"]
  HTML --> Entry["Entry core (~67.9 kB gz) + vendor-react (~95.1 kB gz) + vendor-antd (~342.5 kB gz)"]
  Entry -->|"Lazy route /login"| Login["LoginPage chunk (~2.7 kB gz)"]
  Entry -->|"Lazy shell khi đã đăng nhập"| Layout["AppLayout chunk (~5.2 kB gz)"]
  Layout -->|"Hover / focus mục menu"| Prefetch["routePrefetch -> nạp trước chunk màn nghiệp vụ"]
  Layout -->|"Chỉ nạp khi bấm chuông"| Bell["NotificationDrawer chunk (~2.6 kB gz)"]
```

## 2. Kích thước gói build (`dist/assets`)

| Nhóm tệp | Trước (raw / gzip) | Sau (raw / gzip) | Chênh lệch / Ghi chú |
| --- | --- | --- | --- |
| Tổng toàn bộ bundle (JS + CSS) | 2.067,20 kB / 663,29 kB (53 tệp) | 2.080,17 kB / 669,59 kB (69 tệp) | +6,30 kB gzip tổng do tách siêu dữ liệu nhiều chunk nhỏ + route lazy |
| `vendor-antd-*.js` | 1.167,53 kB / 366,97 kB | 1.086,38 kB / 342,50 kB | -24,47 kB gzip do tách `@ant-design/icons` thành `vendor-icons` |
| `vendor-icons-*.js` | Gộp trong `vendor-antd` | 81,65 kB / 20,90 kB | Tách riêng để cache dài hạn độc lập |
| Nhóm `vendor` tổng hợp | 139,69 kB / 44,53 kB | `vendor-i18n` 19,51 kB + `vendor-tanstack` 10,99 kB + `vendor-state` 8,52 kB + `vendor` 6,63 kB (gzip) | Chia theo tần suất thay đổi (`i18n`, `tanstack`, `redux`) |
| `packages/ui` (`src-*` -> `scw-ui-*`) | 187,38 kB / 57,89 kB | 71,03 kB / 23,47 kB | Không còn đóng gói phần dư không dùng vào cùng một chunk |
| `index-*.js` (app shell + i18n JSON) | 48,01 kB / 16,28 kB (+ `src-*`) | 215,61 kB / 67,89 kB | Gồm các tệp dịch `locales/*.json` và lõi auth/session |
| `index-*.css` (CSS khởi đầu) | 24,88 kB / 5,83 kB | 6,90 kB / 1,94 kB | **-66,7% gzip** tại `/login` do CSS của `AppLayout`, `scw-ui`, `NotificationDrawer` được tách riêng |
| Route shell / auth lazy mới | Đóng gói chung khởi đầu | `AppLayout` 5,18 kB gz · `LoginPage` 2,67 kB gz · `NotificationDrawer` 2,63 kB gz | Không tải `NotificationDrawer` hay menu shell khi mở `/login` |

Biểu đồ trực quan phụ thuộc bundle lưu tại `docs/hieu-nang/bundle-visualizer.html` (`ANALYZE=1 pnpm build`), ngân sách bundle kiểm tra tự động qua `pnpm check:budget` (`scripts/check-bundle-budget.mjs`) trong CI.

## 3. So sánh Lighthouse CLI (dữ liệu thật `:3000`)

### Mobile (Moto G Power / 4x CPU slowdown)

| Route | Điểm Trước → Sau | FCP Trước → Sau | LCP Trước → Sau | TBT Trước → Sau | CLS Trước → Sau | Speed Index Trước → Sau |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | **64 → 78 (+14)** | 4.438 → 3.435 ms | **4.438 → 3.435 ms (-1.003 ms)** | 403 → 295 ms (-108 ms) | 0,0119 → 0,0083 | 4.438 → 3.435 ms |
| `/contracts` | **81 → 86 (+5)** | 1.150 → 1.031 ms | 2.023 → 2.011 ms | **735 → 529 ms (-206 ms)** | 0,0003 → 0 | 1.604 → 1.124 ms |
| `/contracts/B010-2026-0014` | 91 → 91 | 1.025 → 1.019 ms | 1.839 → 2.055 ms | 378 → 362 ms | 0,0001 → 0 | 1.069 → 1.194 ms |
| `/execution/contracts/CT0005` | **86 → 92 (+6)** | 1.017 → 1.026 ms | 1.595 → 1.855 ms | 268 → 344 ms | **0,1768 → 0 (-0,1768)** | 1.017 → 1.026 ms |
| `/execution/contracts` | 92 → 92 | 1.021 → 1.027 ms | 1.812 → 2.090 ms | 321 → 315 ms | 0,0049 → 0,0045 | 1.042 → 1.148 ms |

### Desktop

| Route | Điểm Trước → Sau | FCP Trước → Sau | LCP Trước → Sau | TBT Trước → Sau | CLS Trước → Sau |
| --- | --- | --- | --- | --- | --- |
| `/login` | 100 → 100 | 371 → 277 ms | 371 → 277 ms | 0 → 12 ms | 0,0098 → 0,0096 |
| `/contracts` | 100 → 100 | 274 → 273 ms | 529 → 561 ms | 74 → 62 ms | 0,0011 → 0,0004 |
| `/contracts/B010-2026-0014` | 100 → 100 | 272 → 272 ms | 514 → 552 ms | 18 → 15 ms | 0,0007 → 0,0006 |
| `/execution/contracts/CT0005` | 100 → 100 | 275 → 277 ms | 275 → 523 ms | 17 → 26 ms | 0,0002 → 0 |
| `/execution/contracts` | 100 → 100 | 271 → 294 ms | 271 → 294 ms | 36 → 78 ms | 0,0080 → 0,0078 |

## 4. Đo React `<Profiler>` 1.000 dòng (jsdom + MSW)

| Màn hình (1.000 bản ghi) | Trước (`commits` / `totalActualMs` / `maxCommitMs`) | Sau (`commits` / `totalActualMs` / `maxCommitMs`) | Nhận xét |
| --- | --- | --- | --- |
| `ActivityLogPage` (`audit-1000`, phân trang 20/trang) | 5 / 79,90 ms / 28,69 ms | **5 / 64,96 ms / 25,96 ms** | **-18,7% tổng thời gian render** nhờ memo hoá `sourceOptions` và `columns` |
| `ContractListPage` (`contracts-1000`, phân trang 20/trang) | 7 / 204,87 ms / 95,57 ms | **9 / 187,43 ms / 85,14 ms** | **-8,5% tổng / -10,9% max commit** nhờ `useMemo`/`useCallback` cho `columns`, `tabs`, `customActions` |
| `ContractDetailPage` (`milestones-1000`, 1.000 mốc không phân trang) | 6 / 149,03 ms / 70,92 ms (rerender thụ động) | **8 / 173,02 ms / 90,04 ms** (nhập lọc trực tiếp xuống 11 dòng) | Đã có `virtual >= 200` từ trước; bổ sung lọc cục bộ với `useDeferredValue` + `startTransition` mất ~28,84 ms để lọc 1.000 mốc trong DOM ảo |

## 5. Điểm chưa cải thiện / Giới hạn ghi nhận trung thực

1. **`/login` mobile vẫn còn ở mức 78 (LCP 3.435 ms, TBT 295 ms)**: Nguyên nhân gốc là toàn bộ giao diện (kể cả `UiProvider` ở `App.tsx` và form đăng nhập ở `LoginPage.tsx`) đều dùng Ant Design 6 (`vendor-antd` 342,5 kB gzip). Để đạt >= 90 trên Lighthouse Mobile cần viết màn `/login` bằng HTML/CSS thuần tách khỏi Ant Design hoặc nạp lười `UiProvider`, nằm ngoài phạm vi giữ nguyên UI kit hiện tại.
2. **Dao động LCP/TBT ±100–250 ms giữa các lần chạy mobile**: Trên một số route sau khi đăng nhập (`/contracts/B010-2026-0014`, `/execution/contracts/CT0005`), LCP mobile tăng nhẹ 200–260 ms trong biên độ dao động tải local của Chromium headless và phản hồi API compose, nhưng **CLS tại `/execution/contracts/CT0005` giảm triệt để từ `0,1768` về `0`** (do giữ cố định mã hợp đồng trên breadcrumb và khung chờ `minHeight: 420` thay vì đẩy bố cục khi tiêu đề dài rớt 2 dòng trên màn hẹp).
3. **`virtual` trên `ActivityLogPage` và `ExecutionsPage`**: Thử nghiệm đo cho thấy khi đã phân trang 20 dòng/trang từ server, bật thêm `virtual` của AntD tạo thêm chi phí khởi tạo `rc-virtual-list` (max commit tăng nhẹ trong jsdom) mà không giảm số nút DOM. Vì vậy giữ phân trang 20 dòng chuẩn cho hai màn này và chỉ dùng `virtual >= 200` cho `ContractDetailPage` (hiển thị toàn bộ mốc không phân trang).

## 6. Cách tái lập số liệu

```bash
# 1. Đảm bảo backend compose :3000 đang chạy với dữ liệu seed-demo + seed-datapack
pnpm build
pnpm check:budget
# 2. Chạy profiler 1.000 dòng
PERF_PROFILER_OUT=/tmp/profiler.json pnpm exec vitest run src/features/perf/profiler.bench.test.tsx
```

Các tệp số liệu thô: `docs/hieu-nang/truoc/*.json` và `docs/hieu-nang/sau/*.json`.
