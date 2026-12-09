# Mở màn thực hiện từ danh sách hợp đồng

Chạy frontend và gateway của stack BTL. Các ảnh dùng hợp đồng đã ký
`B010-2026-0003`, được tạo từ hợp đồng mẫu triển khai phần mềm `CT0102` của
CodeCash. BTL lưu hợp đồng trị giá 3.200.000.000 đồng và 5 mốc. Nếu máy tạo mã
khác, thay mã hợp đồng trong hai kịch bản.

1. Đăng nhập `owner@novaan.vn`. Vào **Hợp đồng**, tìm `B010-2026-0003` và
   kiểm tra thanh bên không còn mục riêng **Thực hiện hợp đồng**.
2. Bấm **Mở hợp đồng**. Màn hợp đồng hiển thị **Các mốc (5)** và mốc
   **Đạt kiểm thử UAT**. Mục **Hợp đồng** vẫn được tô sáng trên thanh bên.
   Bấm **Hợp đồng** trên breadcrumb để quay về danh sách.
3. Nhấp tên hợp đồng để mở cửa sổ xem nhanh rồi bấm **Mở hợp đồng**. Kết quả
   vẫn là màn các mốc. Từ menu thao tác của dòng, **Mở trang chi tiết** dẫn
   đến hồ sơ với các tab rà soát và người tham gia.
4. Ở 390 px, đăng nhập `supplier@phuminh.vn`, mở menu và lặp lại thao tác
   **Mở hợp đồng**. Nhà cung cấp xem được mốc của hợp đồng được chia sẻ.
   Mở `/contracts/new` và kiểm tra màn soạn bị chặn quyền.

```sh
pnpm screenshots --url http://127.0.0.1:5183 --scenario docs/kich-ban/contracts-open-execution.scenario.json
pnpm screenshots --url http://127.0.0.1:5183 --scenario docs/kich-ban/contracts-open-execution-mobile.scenario.json
```

Vitest kiểm thêm bản nháp vẫn mở trang hồ sơ và breadcrumb trỏ đến
`/contracts`.
