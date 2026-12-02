Khôi phục Tổng quan theo đầy đủ khung UI cũ, nối API BTL và giữ những hành vi mới. Target `main`, không merge. Phần thiếu read model giữ nguyên component/frame, báo chưa khả dụng; không dựng số tiền, quyết định, tên hoặc bộ luật.

Ngày 2026-12-02, baseline `879fdc4`, commit triển khai `7e682ee`. Nhánh `feat/tv1-restore-dashboard` → `main`; không merge. Commit bằng chứng tiếp theo chỉ thêm tài liệu, kịch bản, công cụ fixture và ảnh (milestones bổ sung hai route kiểm mobile).

| Kiểm tra | Trước | Sau |
| --- | --- | --- |
| pnpm test --maxWorkers=1 | 317/317, 51 tệp | 330/330, 54 tệp |
| Coverage: statements / branches / functions / lines | 97.11 / 90.79 / 97.46 / 97.44% | 97.48 / 90.95 / 97.67 / 97.78% |
| typecheck --force, lint, format:check | PASS | PASS |
| coverage, build, check:budget | PASS | PASS |
| Entry JS gzip / trần | ≤85 kB | 77.06 / 85 kB |
| check:base | PASS | PASS; không sửa nền trong feature |
| Kiểm mobile 390 px | 17 route; overflow 0 | 17 route; overflow 0, errorBoundary false, tinyButtons [] |
| Kịch bản screenshot | baseline mobile | 1280×800 và 390×844, vi/en, tham chiếu cũ + khôi phục + khách chưa đăng nhập đều PASS; 28 PNG |

Build thử ghép mã hai feature trong checkout detached riêng (không merge nhánh) cũng PASS, entry **78.63/85 kB gzip**; mọi budget giữ nguyên.

[Ảnh cạnh nhau](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/ANH_DOI_CHIEU.md), [bảng đối chiếu từng file](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/DOI_CHIEU.md), [checklist](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/CHECKLIST.md), [diff stat từng file](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/DIFF_STAT.md), [mobile metrics](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/MOBILE.json), logs ở `logs/`.

Giữ toàn bộ test hiện có. Các test hiệu năng chỉ đổi nhãn UI/mock contract draft 404 theo khung cũ; ngưỡng, virtual table, deferred search, Profiler vẫn giữ. Các màn contracts/digitize/audit/quản trị quyền không sửa hành vi. EvidenceSubmissionPage, ExecutionsPage, TaskInboxPage, InvoiceFormModal, EvidenceViewer, PdfTile giữ nguyên mã hiện tại. MilestoneJourney giữ trạng thái/quyền, chỉ thêm liên kết theo quyền.

Công cụ screenshot dùng commit `1a9d6de` ở `core/screenshots-visible-targets` → `base`: sửa hit testing/đợi layout sau scroll, 5 test hồi quy +111 test nền =116/116 PASS. Không chỉnh cú pháp assertion/timeout hay ứng dụng để làm ảnh qua. Sau khi core được review/sync, chạy lại bằng pnpm screenshots trực tiếp. Hiện có thể dùng runner từ worktree core với scenario/output tuyệt đối.

**CI GitHub chưa chạy, chưa push/chưa mở PR:** phiên không có gh/ssh/GitHub token/credential helper. Không có Docker; ảnh mới dùng fixture HTTP có nhãn và hình dạng DTO thực tế, không phải E2E backend hay bằng chứng backend phân quyền. Fixture chỉ có trong công cụ test; production không import. Ảnh cũ chạy build/API cũ trên bản sao dữ liệu ngoài repo nguồn; không chỉnh codecash/. Chưa xác nhận E2E stack thật.

Xung đột đã được người dùng xác nhận: giữ toàn bộ frame tài chính/CSV/PDF, báo chưa khả dụng và chặn ghi xuất audit khi API chưa hỗ trợ. Giữ dữ liệu dự kiến từ execution; không suy đoán quyết định, tổng tiền chi/giữ/phạt.

<details>
<summary>Đối chiếu từng file và giữ từ bản mới</summary>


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

</details>

<details>
<summary>Checklist từng khối</summary>


| Khối | Kết quả | Giữ từ bản mới / lý do đổi |
| --- | --- | --- |
| Banner, việc của bạn, thông báo, nút làm ngay/xem, carousel | Giữ toàn bộ bản đã port | API thật, lỗi tải hộp việc, giảm chuyển động, a11y |
| Action bar: hộp việc, tải/soạn hợp đồng, danh sách, ngoại lệ, nhật ký, xác minh, CSV, PDF, làm mới | Khôi phục khung cũ | Quyền route; nhật ký sang /audit/entries; xác minh chưa có route nên bị chặn; CSV/PDF bị chặn khi chưa có audit export |
| Shortcut kết quả Data Pack | Bỏ có lý do | Công cụ chấm Data Pack đã loại khỏi BTL |
| 6 KPI cũ (đến lượt, hợp đồng, đã chi, được chi, giữ, phạt) | Giữ đủ | Số liệu không có nguồn là dấu gạch/chưa khả dụng, không suy từ trạng thái mốc |
| KPI giá trị hợp đồng, số mốc, quá hạn, thông báo chưa đọc | Giữ thêm từ BTL | Chuỗi tiền nguyên đồng qua Money; quyền đọc executions |
| Thanh 5 loại tiền và legend | Giữ khung/nhãn | Không dựng tỷ lệ tiền khi thiếu quyết định, thanh toán |
| Thanh tiền theo trạng thái lịch dự kiến của BTL | Giữ thêm | Ratio BigInt, không Number tiền; ghi rõ ước tính và giới hạn 200 hợp đồng |
| Biểu đồ tháng, legend 4 quyết định, kích thước 322, tháng trống | Khôi phục | Series quyết định chưa có API; chart dự kiến BTL vẫn hoạt động |
| Lịch, đổi tháng, chọn ngày, liên kết mốc | Giữ bản đã port | plannedVnd, Money; đường thực hiện hợp đồng hiện có |
| Cần xử lý + hạn + tiền + mở | Khôi phục | Chỉ dùng các mốc quá hạn biết từ execution; không bịa dispute/confidence/sequence warning |
| Lý do giữ tiền | Khôi phục khung | Thông báo chưa khả dụng khi chưa có API nguyên nhân |
| Phân bố hợp đồng/mốc + bộ chuyển | Khôi phục | Lifecycle ACTIVE/CLOSED/UNKNOWN thật; quyết định mốc chưa khả dụng |
| Bảng 7 cột: hợp đồng, trạng thái, tiến độ, giữ, vấn đề, hạn tiếp, thao tác | Khôi phục đủ | 3 cột ở mobile như cũ; không xếp hạng theo số tiền giữ chưa có; link chi tiết sang execution |
| Xuất CSV đủ các phần + bản in CSS | Giữ mã/khung | Chặn thao tác trước khi endpoint audit export được cung cấp, theo xác nhận của người dùng |
| CSS module | Nguyên văn bản cũ | Dashboard CSS vốn đã giống hoàn toàn; không đổi nền |
| Test cũ | Giữ tất cả | Chép thêm hai test report, hai test tháng; thêm hồi quy thiếu nguồn/quyền/lỗi và tương tác |

Không suy diễn bộ luật/tiền/đánh giá ở trình duyệt. Các lệnh gọi thật nằm ở api.ts và API audit/tasks đang có; endpoint tổng hợp quyết định, nguyên nhân giữ tiền, tổng thanh toán và POST audit export chưa có. Không gửi request tới endpoint giả.

Bổ sung kiểm tra liên kết: audit tổng quát hoạt động; audit theo hợp đồng bị chặn vì màn audit hiện chưa nhận bộ lọc hợp đồng. Không thay đổi feature audit. Nút xác minh chưa có route nên giữ trạng thái chưa khả dụng.

Inbox BTL chưa hỗ trợ bộ lọc dueMonth; chú thích biểu đồ tháng ghi rõ giới hạn này. Khi task request lỗi, KPI không bị biến thành 0 và thông báo lỗi được giữ.

</details>

<details>
<summary>Ảnh cũ/mới cạnh nhau</summary>


Ảnh tham chiếu chạy bản build cũ với bản sao DB độc lập (CT0104); ảnh BTL chạy HTTP fixture thực tế hình dạng API (`c-1`). Hai bộ dữ liệu khác nhau: so bố cục/chức năng, không so số tiền. Fixture chỉ trong tools test, không vào application bundle. Đây không phải E2E backend.

## vi — 1280 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| overview | ![cũ overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/vi/dashboard-old-reference-1280-03-overview.png) | ![BTL overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/vi/restore-dashboard-vi-1280-05-overview.png) |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/vi/dashboard-old-reference-1280-05-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/vi/restore-dashboard-vi-1280-08-milestones.png) |

## vi — 390 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| overview | ![cũ overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/vi/dashboard-old-reference-390-03-overview.png) | ![BTL overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/vi/restore-dashboard-vi-390-05-overview.png) |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/vi/dashboard-old-reference-390-05-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/vi/restore-dashboard-vi-390-08-milestones.png) |

## en — 1280 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| overview | ![cũ overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/en/dashboard-old-reference-1280-03-overview.png) | ![BTL overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/en/restore-dashboard-en-1280-05-overview.png) |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/en/dashboard-old-reference-1280-05-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/en/restore-dashboard-en-1280-08-milestones.png) |

## en — 390 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| overview | ![cũ overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/en/dashboard-old-reference-390-03-overview.png) | ![BTL overview](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/en/restore-dashboard-en-390-05-overview.png) |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/reference/en/dashboard-old-reference-390-05-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-dashboard/docs/bao-cao/restore-dashboard/anh/restored/en/restore-dashboard-en-390-08-milestones.png) |

</details>

<details>
<summary>Diff stat từng file</summary>


Lệnh mỗi mục: `git diff --no-index --stat <tệp nguồn cũ> <tệp đích>`. Exit 1 nghĩa là có khác biệt. Tệp BTL được bảo vệ vẫn được đối chiếu, không chép đè.

### `components/DueCalendar.module.css`

```text
0 files changed (identical)
```

### `components/DueCalendar.tsx`

```text
.../src/features/dashboard/components/DueCalendar.tsx  | 18 ++++++++----------
 1 file changed, 8 insertions(+), 10 deletions(-)
```

### `components/WelcomeBanner.module.css`

```text
0 files changed (identical)
```

### `components/WelcomeBanner.tsx`

```text
.../dashboard/components/WelcomeBanner.tsx         | 114 +++++++++------------
 1 file changed, 50 insertions(+), 64 deletions(-)
```

### `components/charts.test.tsx`

```text
0 files changed (identical)
```

### `components/charts.tsx`

```text
.../src/features/dashboard/components/charts.tsx                      | 4 +++-
 1 file changed, 3 insertions(+), 1 deletion(-)
```

### `components/viz.module.css`

```text
0 files changed (identical)
```

### `lib/months.test.ts`

```text
.../src/features/dashboard/lib/months.test.ts      | 46 +++++++++++++++++-----
 1 file changed, 36 insertions(+), 10 deletions(-)
```

### `lib/months.ts`

```text
.../src/features/dashboard/lib/months.ts           | 36 ++++++++++++++++++----
 1 file changed, 30 insertions(+), 6 deletions(-)
```

### `lib/report.test.ts`

```text
.../src/features/dashboard/lib/report.test.ts      | 40 +++++++++++-----------
 1 file changed, 20 insertions(+), 20 deletions(-)
```

### `lib/report.ts`

```text
.../src/features/dashboard/lib/report.ts           | 53 ++++++++++------------
 1 file changed, 24 insertions(+), 29 deletions(-)
```

### `pages/DashboardPage.module.css`

```text
0 files changed (identical)
```

### `pages/DashboardPage.tsx`

```text
.../src/features/dashboard/pages/DashboardPage.tsx | 1065 +++++++++++---------
 1 file changed, 613 insertions(+), 452 deletions(-)
```

### Toàn thư mục

```text
.../src/features/dashboard/api.test.ts}            |   60 ++
 .../src/features/dashboard/api.ts}                 |  132 +++
 .../features/dashboard/components/DueCalendar.tsx  |   18 +-
 .../dashboard/components/WelcomeBanner.tsx         |  114 +--
 .../src/features/dashboard/components/charts.tsx   |    4 +-
 .../src/features/dashboard/lib/months.test.ts      |   46 +-
 .../src/features/dashboard/lib/months.ts           |   36 +-
 .../src/features/dashboard/lib/overview.test.ts}   |   62 ++
 .../src/features/dashboard/lib/overview.ts}        |  133 +++
 .../dashboard/lib/report-unavailable.test.ts}      |   26 +
 .../src/features/dashboard/lib/report.test.ts      |   40 +-
 .../src/features/dashboard/lib/report.ts           |   53 +-
 .../dashboard/pages/DashboardPage.test.tsx}        |  145 +++
 .../src/features/dashboard/pages/DashboardPage.tsx | 1065 +++++++++++---------
 .../src/features/dashboard/test/fixtures.ts}       |   35 +
 .../features/dashboard/tools/visual-server.mjs}    |  402 ++++++++
 16 files changed, 1779 insertions(+), 592 deletions(-)
```

</details>
