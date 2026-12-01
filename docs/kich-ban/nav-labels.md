# Kịch bản: tên mục menu "Thực hiện hợp đồng"

Mục đích: menu không còn hai mục cùng tên "Hợp đồng"; mục dẫn tới `/execution/contracts` tên là
"Thực hiện hợp đồng" (tiếng Anh: "Contract execution").

Tài khoản: `owner@novaan.vn` (mật khẩu `Passw0rd!`). Dữ liệu: bất kỳ, stack chạy như hướng dẫn ở
`docs/kich-ban/README.md`.

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Đăng nhập, vào `/home`, ngôn ngữ VI | Nhóm "Nghiệp vụ hợp đồng" có ba mục: "Hợp đồng", "Thực hiện hợp đồng", "Việc cần làm" |
| 2 | Bấm "Thực hiện hợp đồng" | Mở `/execution/contracts`; mục này sáng lên trong menu; tiêu đề trang không lỗi |
| 3 | Bấm "Hợp đồng" | Mở `/contracts`; chỉ mục "Hợp đồng" sáng, mục "Thực hiện hợp đồng" không sáng |
| 4 | Đổi ngôn ngữ sang EN (nút ở đầu trang) | Mục đổi thành "Contract execution"; "Contracts" vẫn là danh sách hợp đồng |
| 5 | Đăng nhập `auditor@scw.vn` | Mục "Thực hiện hợp đồng" hiện đúng theo quyền của vai trò này; không lỗi trang |

Đường lỗi: bước 5 chạy với tài khoản không có quyền `contracts:read` phải ẩn hoặc không mở được màn,
không hiện trang lỗi trắng.

Tự động: `pnpm screenshots --scenario docs/kich-ban/nav-labels.scenario.json` (cần lệnh
`pnpm screenshots` từ PR của công cụ chụp).
