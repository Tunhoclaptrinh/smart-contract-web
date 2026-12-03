# Kiểm phân quyền web theo vai trò

Phạm vi: menu thật của `AppLayout`, chặn URL bằng `RequireAuth`, đăng ký quyền của mọi trang trong `router.tsx`. Không thay đổi bố cục màn.

## Chạy tự động

```bash
pnpm test src/features/quality/rbac-coverage.test.tsx
pnpm check
pnpm check:budget
pnpm check:base
```

Bộ test dùng `renderWithApp`, MSW và ma trận effective có sẵn trong `src/test/fixtures/permissions.json`. Fixture này chứa cả quyền audit của service; danh mục nền `packages/contracts/permissions.json` chưa chứa hết các quyền đó. Test không sửa danh mục nền. Ma trận thật do identity trả vẫn quyết định quyền lúc chạy.

Ba nhóm kiểm tra được tham số hoá theo đủ chín vai trò: danh sách đích menu, menu thật (mở ngăn điều hướng ở môi trường kiểm thử), truy cập thẳng một URL bị cấm. Ca thu hồi quyền nạp lại ma trận qua MSW rồi xác nhận màn đang mở bị chặn trước khi hiển thị tiếp.

Bảy trang công khai được loại trừ rõ: `/login`, `/register`, `/auth/callback`, `/forgot-password`, `/reset-password`, `/accept-invitation`, `/public/verify`. Các route có giá trị quyền `null` vẫn nằm trong `RequireAuth`, chỉ miễn quyền nghiệp vụ riêng. Trang thông báo dùng đăng nhập như `GET /notifications` của audit; không có quyền `notifications:read` trong hợp đồng hiện tại.

## Kịch bản trên stack riêng

1. Chạy stack `scwb`, gateway 3010, seed demo như hướng dẫn backend; chạy web ở 5174, proxy đến 3010.
2. Đăng nhập chủ hợp đồng. Menu không có ma trận phân quyền nếu thiếu `administration:update`.
3. Gõ `/platform/permissions`. Mong đợi khung 403; không có nút lưu hoặc lịch sử ma trận.
4. Gõ `/contracts/new` hoặc `/contracts/<id>/digitize` với tài khoản chỉ có `contracts:read`. Mong đợi khung 403, trang soạn/số hoá không được dựng.
5. Đăng nhập kế toán có `payments:transfer`. Mở `/approvals/<contractId>/1`. Mong đợi trang duyệt thanh toán; vai trò thiếu quyền này phải thấy khung 403. Không thực hiện chuyển tiền trong kịch bản RBAC.
6. Đăng nhập SYSTEM_ADMIN, kiểm menu theo ma trận hiện tại; quyền tên vai trò không được vượt quyền đã thu hồi trong ma trận.
7. Thực hiện ở 1280×800 và 390×844. Có thể dùng kịch bản `permission-admin-blocked.scenario.json` cho ca chặn đã có; các tài khoản/record phải tồn tại trong seed đang dùng.

## Tình trạng bằng chứng ngày 03/12/2026

Đã chạy test local với MSW. Phiên không có Docker CLI/socket; người dùng duyệt ghi chưa chạy thật và tiếp tục báo cáo. Chưa chạy các bước stack ở trên, chưa tạo ảnh mới, chưa xác nhận phân quyền backend. Không dùng kết quả MSW thay kết quả stack.
