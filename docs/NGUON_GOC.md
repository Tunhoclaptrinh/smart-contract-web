# Nguồn gốc và phạm vi phát triển

Smart Contract Workflow dùng CodeCash làm nguồn khởi tạo cho một phần giao diện, thư viện
và nghiệp vụ. Mốc nguồn được hồ sơ dự án ghi nhận là
[Code-n-Cash, commit c667ec4](https://github.com/Tunhoclaptrinh/Code-n-Cash/tree/c667ec4).
Bộ UI có thành phần kế thừa UniFlow qua CodeCash. Các ghi nhận nguồn trong lịch sử và mã nguồn
được giữ để truy vết.

## Phân định phần kế thừa và phần của BTL

| Phạm vi              | Nội dung                                                                                            | Bằng chứng                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Kế thừa              | Bố cục màn, thành phần UI, theme, tiện ích, đặc tả nghiệp vụ được dùng làm cơ sở                    | [Phân tích khởi tạo](PHAN_TICH.md), [đối chiếu tệp](DOI_CHIEU_CODECASH.md)                                   |
| Thích nghi giao diện | Kết nối API theo từng service, xử lý quyền, định dạng tiền và vi/en                                 | `src/features/*/api.ts`, `src/shared`, `packages/contracts`; xem bản ứng dụng trên `main`                    |
| Quản lý phiên        | Redux Toolkit cho vòng đời đăng nhập, khôi phục và đăng xuất; TanStack Query cho dữ liệu máy chủ    | [sessionSlice.ts](../src/shared/state/sessionSlice.ts), [useListQuery.ts](../src/shared/lib/useListQuery.ts) |
| Kiểu dữ liệu         | Generic gắn khóa bộ lọc với kiểu giá trị, chuẩn hóa lỗi `unknown`, props UI có kiểu, quy tắc ESLint | [TYPE_SAFETY.md](TYPE_SAFETY.md)                                                                             |
| Kiểm chứng           | Unit/reducer, tương tác, mock API, kiểm tra quyền, độ phủ và build                                  | [Bảng minh chứng](MINH_CHUNG_WEB_NANG_CAO.md), [CHANGELOG](../CHANGELOG.md)                                  |

Bảng này mô tả cách kế thừa và phát triển trong repo. Đóng góp theo thành viên được đối chiếu
bằng commit, PR và thẻ nhiệm vụ; không suy ra tác giả từng dòng chỉ từ tên thư mục.

## Đọc đúng tài liệu theo thời điểm

`PHAN_TICH.md` là phân tích lúc dựng nền; bảng đối chiếu ghi kế hoạch chuyển và nguồn tệp.
Các mô tả như “việc sau phần nền” trong tài liệu đó thuộc thời điểm khởi tạo. Trạng thái hiện tại
cần đối chiếu bản mã, kiểm thử và CI ở nhánh đang xem. Những số liệu đo hiệu năng hay độ phủ
chỉ áp dụng cho phiên bản và môi trường được ghi cùng kết quả.

Repo [smart-contract-services](https://github.com/Tunhoclaptrinh/smart-contract-services)
và bảy repo service chứa backend. Các liên kết trong bảng minh chứng chỉ rõ phần nằm ngoài
repo web, giúp theo dõi đầy đủ một luồng từ giao diện đến nơi kiểm tra nghiệp vụ và lưu dữ liệu.
