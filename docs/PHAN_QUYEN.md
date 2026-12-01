# Quản trị phân quyền (P3)

Màn `/platform/permissions` dành cho SYSTEM_ADMIN có `administration:update`. API identity là nguồn
của ma trận; Redux chỉ giữ danh tính phiên. `useSession()` suy ra permissions từ query
`permission-matrix/<userId>` lấy `/permissions/effective`, không dùng permissions cũ trong token.
Query tự làm mới mỗi 30 giây và khi focus lại; lỗi hoặc đang tải không cấp quyền từ phiên cũ.

## Giao diện

Ant Design Table hiển thị quyền theo hàng, vai trò theo cột; Select phạm vi có màu, lọc phân hệ.
Đổi Select mở hộp thoại xác nhận với lý do bắt buộc (tối đa 1.000 ký tự). Lưu từng ô bằng PUT
`/permissions/matrix/{role}/{permissionKey}` với `scope`, `reason`, `version`. Reset cần xác nhận
hai bước và lý do, gửi POST `/permissions/matrix/reset`. Server quyết định các chốt bảo vệ;
web dịch lỗi quản trị cuối cùng, tự nâng quyền, vượt maxScope và xung đột phiên bản bằng vi/en.
Khi version cũ, đóng hộp thoại và chọn lại ô sau khi ma trận tải lại, tránh áp dụng nhầm phiên bản.

Lịch sử lấy GET `/permissions/matrix/history`, gồm người sửa, vai trò người sửa, thời gian, phiên bản,
vai trò/quyền trước–sau và lý do. Sau khi ghi thành công, cập nhật cache ma trận hiện hành rồi
invalidate lịch sử và effective query để menu, route và nút đổi ngay trong cùng phiên.

## Các lớp bảo vệ

- `ROUTE_PERMISSIONS` dùng chung cho `navFor` và `RequireAuth`. Danh mục menu gom màn đã đăng ký
  của mọi vai trò rồi lọc theo grant, nên cấp quyền mới không bị danh sách menu vai trò cũ chặn.
- `withPermission` chặn cả trang; `Can` hỗ trợ render props cho từng nút.
- `usePermission<T extends string>` nhận một quyền hoặc danh sách quyền generic, chế độ all/any.
- API vẫn kiểm JWT, role, quyền và phạm vi bản ghi; UI không thay thế kiểm tra backend.
- `Forbidden` là khối 403 thống nhất cho route, HOC và lỗi API. ApiClient gọi onForbidden cho
  request, download, stream; platform phát sự kiện để ApiForbiddenBoundary trong shell hiển thị
  khối này, có nút thử lại và reset khi điều hướng sang trang khác.

## Kiểm tra và tích hợp

`PermissionAdmin.test.tsx` có 14 test mới: ma trận, lưu ô, lý do, huỷ, bảo vệ quản trị cuối, lọc,
reset kép, lỗi 403, Can cập nhật theo API, HOC, menu/route, kiểu generic và từ chối quyền cache khi API lỗi. MSW dùng đường dẫn,
body và response theo `btl-backend-identity/service/openapi.yaml`; fixture JSON chỉ dùng trong test.
`renderWithApp` seed cache ma trận riêng cho từng user test, không dùng fixture trong mã production.

Chạy `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm coverage`, `pnpm build`.
Máy hạn chế tiến trình có thể dùng `pnpm test --maxWorkers=2` và `pnpm coverage --maxWorkers=2`.
Bảng rộng cuộn trong khung Table để giữ bố cục ở 390 px; các nút và nhãn dùng i18next.

Backend cần triển khai PR chassis + identity trước web: ma trận cũ chưa có administration:update
sẽ không mở màn quản trị mới. Các service Node cần đồng bộ chassis và BUS_URL; decision lấy
snapshot qua HTTP với JWKS_URL. Không có thay đổi hoặc triển khai môi trường thật từ commit local.

Kết quả local của P3: 110 test Vitest xanh; coverage dòng 64,16% (ngưỡng nhánh nền 50%),
Can đạt 100% dòng. Typecheck, lint, format và production build đều xanh.
CI từ xa chưa chạy vì phiên làm việc chỉ commit cục bộ theo yêu cầu; chưa chạy stack Docker.
