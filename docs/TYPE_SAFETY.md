# Kiểu dữ liệu phần nền dùng chung

Nhánh `core/strict-shared-types` xử lý yêu cầu TypeScript của BTL Web nâng cao.

- `useFilters<T extends object>` ràng buộc giá trị theo từng khóa bằng `T[K]`, hỗ trợ cả
  interface không có index signature; dùng `Partial<T>` cho cập nhật nhiều trường.
- `useAsync<T>` nhận lỗi `unknown`, giữ nguyên `Error` hoặc chuẩn hóa lỗi khác thành `Error`.
- UI dùng kiểu ref, form, upload, cột, phân trang và lựa chọn hàng của React/Ant Design,
  generic theo bản ghi; bỏ index signature `any` trên props bảng.
- Storage mặc định trả `unknown`; hook phân trang nhận đúng các trường cần dùng.
- ESLint bật `@typescript-eslint/no-explicit-any: error`. Ngoại lệ duy nhất là bộ chứa callback
  nội bộ của event bus: tên sự kiện động có payload khác nhau, cần xóa kiểu payload khi lưu
  chung. Dòng ngoại lệ có chú thích và ESLint suppression nêu rõ lý do; API vẫn có generic.

Kiểm tra: `pnpm check`. Kiểm thử `src/shared/lib/sharedHooks.test.tsx` kiểm tra lỗi bất đồng bộ,
khôi phục sau lỗi, giá trị bộ lọc `0`/`false`, bỏ giá trị rỗng, reset và lỗi kiểu khóa/giá trị
qua `@ts-expect-error`. Cần kiểm tra lại bản ghép với `main` trước khi hợp nhất.
