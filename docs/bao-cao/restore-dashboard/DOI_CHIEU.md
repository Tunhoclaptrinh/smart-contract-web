# Đối chiếu khôi phục dashboard

Baseline: `879fdc4` (`origin/main`). Nguồn cũ chỉ đọc: `../codecash/apps/web/src/features/dashboard`.

| Tệp cũ → mới (cùng tên dưới `src/features/dashboard`) | Dòng cũ | Dòng mới trước | Trạng thái trước | Giữ từ bản mới |
| --- | ---: | ---: | --- | --- |
| `components/DueCalendar.module.css` | 206 | 206 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/DueCalendar.tsx` | 154 | 152 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/WelcomeBanner.module.css` | 369 | 369 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/WelcomeBanner.tsx` | 359 | 345 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/charts.test.tsx` | 64 | 64 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/charts.tsx` | 440 | 442 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/viz.module.css` | 413 | 413 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `lib/months.test.ts` | 31 | 26 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `lib/months.ts` | 31 | 24 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `lib/report.test.ts` | 100 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `lib/report.ts` | 98 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `pages/DashboardPage.module.css` | 460 | 460 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `pages/DashboardPage.tsx` | 877 | 266 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
