# Diff stat từng tệp đối chiếu

Lệnh mỗi mục: `git diff --no-index --stat <tệp nguồn cũ> <tệp đích>`. Mã thoát 1 là có khác biệt, không phải lỗi kiểm tra.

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
.../src/features/dashboard/pages/DashboardPage.tsx | 1054 +++++++++++---------
 1 file changed, 605 insertions(+), 449 deletions(-)
```
