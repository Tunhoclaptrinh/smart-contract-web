# Báo cáo hiệu năng P5 — Tối ưu tuyến, bảng dữ liệu và CLS

Báo cáo này tổng hợp phần tối ưu trên nhánh nghiệp vụ `feat/perf-measured` cùng kết quả đo kết hợp với phần nền `core/perf-base` (chi tiết tệp thô và biểu đồ `bundle-visualizer.html` lưu tại nhánh nền `docs/hieu-nang/`).

## 1. Các tối ưu đã thực hiện trên nhánh `feat/perf-measured`

| Thành phần | Vấn đề đo được trước khi sửa | Thay đổi thực hiện |
| --- | --- | --- |
| `src/router.tsx` | Import tĩnh `LoginPage` và `AppLayout` làm trình duyệt tải cả shell đăng nhập + thanh điều hướng khi mở `/login` (Mobile score **64**, LCP **4.438 ms**). | Chuyển `/login` và `AppLayout` sang `lazy` với `HydrateFallback: () => null`. |
| `src/features/milestones/pages/ContractDetailPage.tsx` | Đưa tên hợp đồng dài lên breadcrumb khiến trên mobile rớt 2 dòng sau khi tải API và `PageState` không giữ chiều cao, gây **CLS 0,1768**; thiếu bộ lọc tìm mốc cục bộ. | Dùng mã hợp đồng ổn định (`contract.code ?? contractId`) trên breadcrumb, hiển thị tên đầy đủ trong `<Typography.Title level={4}>`, giữ khung chờ `minHeight: 420`, thêm ô tìm mốc dùng `useDeferredValue` + `startTransition` và memo hoá `columns` + `filteredMilestones` (giữ `virtual >= 200`). |
| `src/features/milestones/pages/ExecutionsPage.tsx` | Tìm kiếm chỉ gửi khi nhấn Enter/Search; dựng lại mảng `columns` mỗi lần render. | Bổ sung debounce 250 ms cho ô tìm kiếm (vẫn hỗ trợ nhấn Enter gửi ngay) và `useMemo` cho `columns`. |
| `src/features/audit/ActivityLogPage.tsx` | Dựng lại `options` và `columns` mỗi lần đổi trang/bộ lọc. | Memo hoá `sourceOptions` và `columns` với `useMemo`. |
| `src/features/contracts/pages/ContractListPage.tsx` | Dựng lại `columns`, `tabs`, `party`, `customActions` mỗi lần render. | Bọc `useCallback`/`useMemo` để giữ tham chiếu ổn định truyền vào `DataTable`. |

## 2. Kết quả đo trước / sau (cùng dữ liệu DataPack + Demo)

### Lighthouse Mobile (tổng hợp trên bản dựng kèm `core/perf-base`)

| Tuyến | Điểm Trước → Sau | LCP Trước → Sau | TBT Trước → Sau | CLS Trước → Sau |
| --- | --- | --- | --- | --- |
| `/login` | **64 → 78 (+14)** | **4.438 → 3.435 ms (-1.003 ms)** | 403 → 295 ms (-108 ms) | 0,0119 → 0,0083 |
| `/contracts` | **81 → 86 (+5)** | 2.023 → 2.011 ms | **735 → 529 ms (-206 ms)** | 0,0003 → 0 |
| `/contracts/B010-2026-0014` | 91 → 91 | 1.839 → 2.055 ms | 378 → 362 ms | 0,0001 → 0 |
| `/execution/contracts/CT0005` | **86 → 92 (+6)** | 1.595 → 1.855 ms | 268 → 344 ms | **0,1768 → 0 (-0,1768)** |
| `/execution/contracts` | 92 → 92 | 1.812 → 2.090 ms | 321 → 315 ms | 0,0049 → 0,0045 |

*Desktop*: cả 5 tuyến đều giữ **100/100** trước và sau tối ưu (`FCP 272–294 ms`, `LCP 277–561 ms`, `CLS <= 0,0078`).

### React `<Profiler>` 1.000 bản ghi (`src/features/perf/profiler.bench.test.tsx`)

| Kịch bản | Trước (`commits` / `totalActualMs` / `maxCommitMs`) | Sau (`commits` / `totalActualMs` / `maxCommitMs`) | Ghi chú |
| --- | --- | --- | --- |
| `audit-1000` (`ActivityLogPage`) | 5 / 79,90 ms / 28,69 ms | **5 / 64,96 ms / 25,96 ms** | Giảm 18,7% tổng thời gian render |
| `contracts-1000` (`ContractListPage`) | 7 / 204,87 ms / 95,57 ms | **9 / 187,43 ms / 85,14 ms** | Giảm 8,5% tổng / 10,9% max commit |
| `milestones-1000` (`ContractDetailPage`) | 6 / 149,03 ms / 70,92 ms (rerender thụ động) | **8 / 173,02 ms / 90,04 ms** (có gõ lọc từ 1.000 → 11 mốc) | Bước lọc tức thời tốn ~28,84 ms trên DOM ảo |

## 3. Những điểm không thay đổi / Kết luận trung thực

- **Phát hiện thực nghiệm với `virtual` trên bảng đã phân trang**: Thử bật `virtual` (>= 200 phần tử) trên `ActivityLogPage` và `ExecutionsPage` khi bảng đã phân trang 20 dòng/trang khiến `rc-virtual-list` tăng nhẹ thời gian commit so với bảng chuẩn 20 dòng, nên đã hoàn tác để chỉ áp dụng `virtual >= 200` tại `ContractDetailPage` (hiển thị toàn bộ mốc không phân trang).
- **Giới hạn Ant Design trên `/login` mobile**: Điểm Mobile đạt 78/100 thay vì > 90/100 do `vendor-antd` (342,5 kB gzip) vẫn phải phân tích cú pháp ở màn đăng nhập vì `UiProvider` và form đăng nhập dùng linh kiện AntD.
