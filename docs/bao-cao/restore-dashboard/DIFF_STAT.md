# Diff stat từng tệp đối chiếu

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
