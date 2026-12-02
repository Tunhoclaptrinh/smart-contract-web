# Đối chiếu tệp cũ → mới: dashboard

Baseline `879fdc4`; số dòng là trước/sau khi hợp nhất. Mọi tệp cùng tên đã diff trước khi chép. Mã cũ chỉ đọc.

| Tệp dưới `features/dashboard` | Dòng cũ | BTL trước | BTL sau | Trạng thái / lý do | Giữ từ bản mới |
| --- | ---: | ---: | ---: | --- | --- |
| `components/DueCalendar.module.css` | 206 | 206 | 206 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/DueCalendar.tsx` | 154 | 152 | 152 | chép khung, đổi API/tiền/quyền/i18n | Giữ nguyên bản đã port: DueItem plannedVnd, Money, điều hướng execution, thao tác tháng/ngày |
| `components/WelcomeBanner.module.css` | 369 | 369 | 369 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/WelcomeBanner.tsx` | 359 | 345 | 345 | chép khung, đổi API/tiền/quyền/i18n | Giữ nguyên bản đã port: tasks/notifications thật, unread, quyền, reduced motion, pause/focus |
| `components/charts.test.tsx` | 64 | 64 | 64 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/charts.tsx` | 440 | 442 | 442 | chép khung, đổi API/tiền/quyền/i18n | Giữ formatAxis + thang tỷ lệ BigInt, tiền tooltip nguyên đồng; mọi chart/legend cũ vẫn có |
| `components/viz.module.css` | 413 | 413 | 413 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `lib/months.test.ts` | 31 | 26 | 57 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `lib/months.ts` | 31 | 24 | 55 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `lib/report.test.ts` | 100 | 0 | 100 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `lib/report.ts` | 98 | 0 | 93 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/DashboardPage.module.css` | 460 | 460 | 460 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/DashboardPage.tsx` | 877 | 266 | 1038 | chép khung, đổi API/tiền/quyền/i18n | API thật, quyền ma trận; lỗi tải task; KPI execution/unread; ước tính lịch; Money/BigInt; query refresh cả task; 390 px/a11y |

Các phần bổ sung chỉ có ở BTL (api.ts, test, test fixture, công cụ chụp, các Execution* để giữ hành vi) được giữ; không xóa test. Xem CHECKLIST.md cho từng cột/tab/panel và nguồn dữ liệu.
