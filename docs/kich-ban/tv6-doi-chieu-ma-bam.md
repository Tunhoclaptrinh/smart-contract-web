# Kịch bản demo TV6 — Nhật ký, mã băm và toàn vẹn

Mở [web BTL](http://127.0.0.1:5173). Cần stack demo có ít nhất hai mục đã niêm phong cùng một nguồn để đối chiếu liên kết, một mốc neo nếu muốn trình bày chữ ký Signing, và một PDF đã ký để chạy phần đối tác. Trên stack nghiệm thu có hợp đồng `B010-2026-0006` để lấy PDF. Đăng nhập bằng **Tài khoản demo**. Mở tab ẩn danh khi đổi vai trò để giữ các phiên riêng.

| Người thao tác                   | Tài khoản demo                                                                            | Phần họ trình bày                                                                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TV6, kiểm toán viên              | `auditor@scw.vn`                                                                          | Tổng quan kiểm toán, nhật ký, mã băm bản ghi, đối chiếu đầu chuỗi và chữ ký neo.                                                                          |
| TV6, kiểm soát viên doanh nghiệp | `controller@novaan.vn`                                                                    | Nhật ký theo tổ chức và ca bị chặn kiểm tra toàn hệ.                                                                                                      |
| TV6, quản trị hệ thống           | `sysadmin@scw.vn`                                                                         | Theo dõi hàng đợi lỗi và chỉ phát lại tin từ kịch bản thử riêng.                                                                                          |
| TV2, TV4 và TV5                  | Chủ hợp đồng `owner@novaan.vn`, người duyệt tài chính `finance@novaan.vn`                 | Tạo dữ liệu nghiệp vụ, đưa mốc tới trạng thái đủ điều kiện và thực hiện chi trong luồng của từng thành viên. TV6 quan sát nhật ký, ngoại lệ và thông báo. |
| TV3 và đối tác                   | Nhà cung cấp `supplier@phuminh.vn` khi ký. Khách dùng tab ẩn danh khi xác minh công khai. | TV3 phụ trách ký, xác minh PDF và chữ ký. Đối tác cầm PDF đã ký hoặc mã SHA-256 của PDF.                                                                  |

## Lượt TV6 — Thao tác trên giao diện

1. Dùng tài khoản kiểm toán viên, mở **Tổng quan kiểm toán** (`/audit/overview`). Mong đợi thấy hoạt động gần đây, trạng thái chuỗi và đường dẫn đến Nhật ký. Chọn **Nhật ký kiểm toán** (`/audit/entries`).
2. Trong Nhật ký, lọc theo nguồn `identity` hoặc một nguồn có dữ liệu. Ghi lại **nguồn** và **số thứ tự** của một dòng đã niêm phong. Chọn **Xem chi tiết**. Mong đợi thấy mã yêu cầu, mã băm bản ghi và mã băm trước. Mã yêu cầu dùng để tìm cùng một yêu cầu trong log của các service.
3. Bấm nút sao chép cạnh **Mã băm bản ghi**, rồi bấm **Đối chiếu** tại đúng dòng mã. Dán vào **Mã băm tham chiếu** và bấm **So sánh mã băm**. Mong đợi thấy **Hai mã băm khớp nhau**. Khi bàn giao giá trị, gửi đủ 64 ký tự cùng nguồn, số thứ tự và tên trường.
4. Đổi một ký tự hex khác rồi so sánh lại. Mong đợi thấy **Hai mã băm khác nhau**. Thử nhập `abc`. Mong đợi thông báo định dạng phải đủ 64 ký tự hex. Kết quả khớp ở bước 3 chỉ xác nhận hai chuỗi ký tự giống nhau.
5. Đóng hộp thoại. Nếu có hai mục liên tiếp cùng nguồn, sao chép **Mã băm trước** của mục sau rồi mở mục trước. Dán vào ô đối chiếu **Mã băm bản ghi** của mục trước. Mong đợi khớp. Với mục đầu chuỗi, xem mô tả ngay trong hộp đối chiếu thay cho việc tìm mục #0.
6. Từ chi tiết Nhật ký, chọn **Mở kiểm tra chuỗi và chữ ký neo**. Bấm **Kiểm tra lại** ở `/integrity`. Mong đợi API kiểm lại chuỗi, hiển thị kết quả từng nguồn, và hiển thị trạng thái chữ ký neo nếu có neo. Mở **Đầu chuỗi và mã băm**, đọc số thứ tự và mã. Trong **Mốc neo đã ghi**, đối chiếu giá trị ở cùng nguồn và cùng số thứ tự. Neo cũ có thể ở một vị trí thấp hơn đầu chuỗi hiện tại.
7. Đổi sang `controller@novaan.vn`. Mở Nhật ký, mong đợi dữ liệu theo phạm vi tổ chức và vẫn đối chiếu được mã trong bản ghi được xem. Truy cập trực tiếp `/integrity`. Mong đợi tài khoản bị chặn kiểm tra toàn hệ.
8. Dùng chủ hợp đồng mở **Ngoại lệ** (`/exceptions`). Lọc **Chờ xử lý** để xem lý do, mốc, chứng từ và đề xuất trong phạm vi hợp đồng. Với dữ liệu đã phát sinh sự kiện, mở **Thông báo** (`/audit/notifications`) bằng tài khoản có tên trong danh sách người nhận, mở một thông báo và đánh dấu đã đọc. Mong đợi trạng thái đọc thay đổi. Dùng tài khoản ngoài danh sách để đối chiếu số thông báo của cùng sự kiện.
9. Dùng `sysadmin@scw.vn` mở `/audit/dlq`. Mong đợi danh sách hàng đợi lỗi và số lần thử, hoặc trạng thái trống nếu chưa có tin lỗi. Khi demo phát lại, dùng tin của kịch bản thử riêng và đối chiếu đúng hàng đợi gốc.
10. Mở **Hướng dẫn → Kiểm tra toàn vẹn** (`/guide/integrity`). Mong đợi có giải thích loại mã, cách đối chiếu, kiểm tra chuỗi và đường dẫn xác minh công khai dành cho đối tác.

## Lượt đối tác — TV3 phụ trách xác minh PDF

1. Bên gửi đưa cho đối tác **PDF đã ký** hoặc **SHA-256 của chính tệp đã ký**. Có thể gửi cả hai để bên nhận kiểm chứng. Mã băm Nhật ký của TV6 dùng để dẫn chiếu mục kiểm toán.
2. Trong tab ẩn danh, đối tác mở `/public/verify`, chọn PDF hoặc nhập mã SHA-256 của PDF rồi bấm xác minh. Mong đợi nhận kết quả từ Signing. Khi PDF đã ký có hồ sơ hợp lệ, hệ thống trả trạng thái hợp lệ. Ca âm dùng một mã khác đúng định dạng để kiểm kết quả không tìm thấy hồ sơ phù hợp.
3. Trở về lượt kiểm toán viên. TV6 trình bày chuỗi nhật ký và mốc neo ở `/integrity`. Signing cung cấp chữ ký neo và khóa xác minh theo `keyId`. Đối tác sử dụng trang công khai cho PDF của họ.

## Chạy kiểm thử và chụp ảnh

```powershell
pnpm exec vitest run src/features/audit src/features/guide/GuidePage.test.tsx --pool=threads --maxWorkers=1
pnpm build
$env:MOBILE_ROUTES = '/audit/entries,/integrity,/guide/integrity'
pnpm test:mobile
```

Chụp ảnh ở hai kích thước 1280 px và 390 px trên web đã build và nối gateway. Mở preview bằng `pnpm exec vite preview --host 127.0.0.1 --port 4178` với `VITE_API_PROXY` trỏ đến cổng gateway, rồi chạy lệnh dưới đây trong terminal khác.

```powershell
pnpm screenshots --url http://127.0.0.1:4178 --scenario docs/kich-ban/tv6-doi-chieu-ma-bam.scenario.json
```

Ca sao chép rồi dán đúng mã của mục hiện tại được kiểm trong bộ test giao diện và bước 3 của kịch bản bấm tay. Bộ kiểm mobile dùng fixture để kiểm tràn ngang.

### Kiểm hai bản ghi liên tiếp trên stack thật

Mở preview như trên. Chạy lệnh sau từ `btl-frontend`.

```powershell
$env:WEB_URL = 'http://127.0.0.1:4178'
node src/features/audit/tools/hash-link-scenario.mjs
```

Kịch bản đăng nhập kiểm toán viên, chọn hai mục liên tiếp đã niêm phong của nguồn `contract` và lấy **mã băm trước** của mục sau từ API. Sau đó kịch bản mở mục trước trên giao diện, đối chiếu mã nhận được, rồi thử lại với một ký tự đã đổi. Kết quả mong đợi lần lượt là **Hai mã băm khớp nhau** và **Hai mã băm khác nhau**. Kịch bản dùng dữ liệu đang có trên stack và chạy ở cả 1280 px lẫn 390 px.

| Kết quả                | 1280 px                                                      | 390 px                                                      |
| ---------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| Hai mục liên tiếp khớp | [Ảnh](anh/tv6-lien-ket-ma-bam-1280-09-ma-bam-truoc-khop.png) | [Ảnh](anh/tv6-lien-ket-ma-bam-390-09-ma-bam-truoc-khop.png) |
| Đổi một ký tự          | [Ảnh](anh/tv6-lien-ket-ma-bam-1280-15-doi-mot-ky-tu.png)     | [Ảnh](anh/tv6-lien-ket-ma-bam-390-15-doi-mot-ky-tu.png)     |

| Bước chụp tự động                       | 1280 px                                                    | 390 px                                                    |
| --------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------- |
| Mở hộp đối chiếu                        | [Ảnh](anh/tv6-doi-chieu-ma-bam-1280-05-hop-doi-chieu.png)  | [Ảnh](anh/tv6-doi-chieu-ma-bam-390-05-hop-doi-chieu.png)  |
| Báo sai định dạng                       | [Ảnh](anh/tv6-doi-chieu-ma-bam-1280-09-sai-dinh-dang.png)  | [Ảnh](anh/tv6-doi-chieu-ma-bam-390-09-sai-dinh-dang.png)  |
| Kiểm lại chuỗi                          | [Ảnh](anh/tv6-doi-chieu-ma-bam-1280-14-kiem-lai-chuoi.png) | [Ảnh](anh/tv6-doi-chieu-ma-bam-390-14-kiem-lai-chuoi.png) |
| Hướng dẫn cho kiểm toán viên và đối tác | [Ảnh](anh/tv6-doi-chieu-ma-bam-1280-17-huong-dan.png)      | [Ảnh](anh/tv6-doi-chieu-ma-bam-390-17-huong-dan.png)      |
