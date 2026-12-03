# Xem quyết định đã lưu của mốc

## Luồng thật qua gateway (cần Docker)

1. Xác nhận cổng gateway 3000 đang trống và không có stack của dự án khác dùng chung tài nguyên.
2. Trong `btl-backend`, chạy `RABBITMQ_UI_PORT=25680 docker compose up -d --wait`.
3. Chạy `pnpm dev` trong web. Đăng nhập demo bằng tài khoản có `contracts:read`, `engine:read`
   và `engine:evaluate`. Lấy access token qua demo login, không ghi token vào tài liệu/ảnh/log.
4. Người kiểm dùng API client gửi một body hợp lệ `SCW_MILESTONE_FACTS_V1` tới
   `POST /api/v1/evaluations` qua gateway, không đặt dryRun. Dùng đúng contractId và milestoneId
   execution đã trả, phiên bản/scope luật có thật; không dựng facts trong mã web.
5. Xác nhận response persisted:true và evaluationId. Gọi lại cùng facts: cùng ID, không thêm lần chấm.
6. Mở `/execution/contracts/<contractId>`, mở dòng mốc rồi bấm biểu tượng xem vết quyết định.
   Kiểm quyết định/lý do, đủ đồng ở ba ô tiền, điều kiện, rule set ID/version/SHA-256.
7. Mở thông tin kỹ thuật: confidence/factors, evaluationId, factsSha256, decisionSha256, engine build.
8. Mở vết luật và toàn bộ bảng luật: đủ bảy cột; bảng sự kiện giữ năm cột. Xem variables và mã chứng cứ.
   Replay, thanh toán, người chịu trách nhiệm, hồ sơ sự kiện đầy đủ và lịch sử chưa được mở khoá.
9. Đổi ngôn ngữ vi/en; kiểm ở 1280×800 và 390×844. 390 px không tràn trang, bảng cuộn trong khung.
10. Kiểm ca 404 DECISION_NOT_FOUND: “Mốc chưa được chấm”; 403: thiếu quyền; 503: lỗi tạm thời và thử lại.
    Khi hai ID chưa khớp (MILESTONE_ID_VERIFIED chưa chốt), không sửa ID ở web để né trạng thái chưa chấm.
11. Chỉ khi stack do lượt kiểm này bật: dừng web và chạy `docker compose down`. Không xoá volume.

Không có Docker trong phiên triển khai này; bước 2–5 và E2E gateway **chưa xác nhận**.

## Kịch bản ảnh có thể chạy lại

Hai tệp `milestones-decision-live-vi.scenario.json` và `-en.scenario.json` đi từ danh sách mốc
qua nút xem vết, kiểm text rồi chụp khung quyết định và trace ở cả hai kích thước.
Fixture nhỏ viết tay chỉ dùng kiểm giao diện, tách khỏi imports/bundle ứng dụng; không phải Data Pack
và không phải kết quả chấm thật. Không dùng fixture này thay bài kiểm gateway phía trên.

```sh
DECISION_LIVE=1 VISUAL_PORT=5182 node src/features/milestones/tools/visual-server.mjs
VITE_API_PROXY=http://127.0.0.1:5182 pnpm dev
pnpm screenshots --scenario docs/kich-ban/milestones-decision-live-vi.scenario.json --out /tmp/decision-shots/vi
pnpm screenshots --scenario docs/kich-ban/milestones-decision-live-en.scenario.json --out /tmp/decision-shots/en
```

Chọn cổng khác nếu cổng trên đã có người dùng; không dừng tiến trình khác. Chỉ giữ các PNG cần đối chiếu
trong báo cáo, xoá báo cáo máy/ảnh FAIL trong thư mục tạm sau khi kiểm. Dừng cả hai server của lượt kiểm.
