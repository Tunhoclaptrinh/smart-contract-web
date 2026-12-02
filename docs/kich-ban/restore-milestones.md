# Khôi phục Chi tiết hợp đồng / mốc

Tài khoản: `owner@novaan.vn` (`Passw0rd!`) có `contracts:read`; ngoại lệ cần `exceptions:propose`. Nộp/duyệt giữ quyền thực tế của workspace hiện có.
Dữ liệu: hợp đồng mới ACTIVE sau contract#17, có mốc và binding ruleSet ID/version, hash/timestamp. Thay `c-1`/mốc 1 bằng ID/sequence thực tế khi chạy stack.

1. Vào `/execution/contracts/c-1`: đủ 9 tab cũ; tên hai tổ chức thật, giá trị nguyên đồng, điều khoản và timeline.
2. Thu/mở mốc bằng nút tên hoặc Enter/Space: rail, status, hạn, tiền, pending, Journey và workspace vẫn có. Tìm theo tên/số; lọc đã xong chỉ COMPLETED/REJECTED như BTL. Trên 3 mốc mặc định đóng, ≥200 mốc dùng bảng ảo + Profiler.
3. Bấm Hợp đồng thông minh: thấy đúng ruleSet ID/version + hash/thời điểm của signed execution. Engine/clauses thiếu dữ liệu ghi chưa khả dụng.
4. Bấm Hồ sơ & sự kiện: đủ các cột thời gian/người ghi/loại/trạng thái/mốc/nội dung/tài liệu, sort/filter/pagination. Mở rộng để xem EvidenceViewer hiện có. Người ghi chưa biết không bị chế thành ID hoặc tên giả.
5. Bấm Lịch sử trạng thái: lifecycle BTL + lịch sử action theo mốc; model status-change chi tiết thiếu được ghi rõ.
6. Bấm menu ba chấm của tab → Người tham gia: hai tên tổ chức thật; member thiếu tên ghi rõ mã người dùng + trạng thái thiếu tên.
7. Mở `?tab=amendments`, `?tab=liquidation`: giữ khung, báo thiếu API; không tạo bản ghi hoặc gửi workflow request.
8. Bấm truy vết mốc hoặc mở `/contracts/c-1/milestones/1/decision`: giữ các panel và trace, có thể mở trace xem đủ cột, biến, lịch sử và replay bị chặn. Với quyền exceptions:propose, nhập mã sự kiện thật/lý do để gửi đúng execution endpoint. 403/409 giữ nội dung và dịch lỗi.
9. Mở `/approvals/c-1/1`: thông báo capability thiếu, vẫn có Journey và đường về workspace nộp/duyệt đã chạy đúng. Không giả evaluation/payment instruction.
10. Bấm Cách dùng ở header: drawer hướng dẫn và link mở trang đầy đủ hoạt động. Truy vết/duyệt dùng hướng dẫn tác vụ hiện có trong BTL.
11. Đăng xuất rồi vào chi tiết: chuyển đến đăng nhập. Tài khoản thiếu contracts:read bị chặn trước khi tải dữ liệu. Tắt execution hoặc dùng ID không tồn tại: lỗi/retry hoặc not-found, không dữ liệu giả.

Kịch bản vi/en chạy cả 1280×800 và 390×844:

```sh
pnpm screenshots --scenario docs/kich-ban/restore-milestones-vi.scenario.json --out docs/bao-cao/restore-milestones/anh/restored/vi
pnpm screenshots --scenario docs/kich-ban/restore-milestones-en.scenario.json --out docs/bao-cao/restore-milestones/anh/restored/en
pnpm screenshots --scenario docs/kich-ban/restore-milestones-guest-vi.scenario.json
```

Ảnh của phiên này dùng fixture HTTP có nhãn rõ: `pnpm build`, `node src/features/milestones/tools/visual-server.mjs` (5182), thêm `--url http://127.0.0.1:5182`. Fixture nằm trong công cụ test, không đi vào application bundle. **Chưa phải E2E stack thật (không Docker).** Trên stack thật, dùng hợp đồng mới và đổi ID trong JSON; ảnh không thay thế kiểm tra quyền/scoping trên backend.

Công cụ nền hiện có lỗi scrollIntoView với tab Ant Design. Bản sửa tách riêng nhánh `core/screenshots-visible-targets` → `base`; replay cần bản sửa đó được sync. Phiên này chạy bằng `pnpm --dir ../btl-frontend-screenshot-core screenshots --scenario <đường-dẫn-tuyệt-đối-JSON> --out <đường-dẫn-ảnh> --url http://127.0.0.1:5182`, không đưa sửa nền vào feature.

Tham chiếu cũ: bản build sẵn + API cũ với bản sao dữ liệu ngoài repo nguồn, cổng 3018, hợp đồng CT0104. `REFERENCE_SCREENSHOT_SCRIPT=../btl-frontend-screenshot-core/scripts/screenshots.mjs node docs/kich-ban/reference-screenshots.mjs --url http://127.0.0.1:3018 --scenario docs/kich-ban/restore-milestones-reference-vi.scenario.json --out docs/bao-cao/restore-milestones/anh/reference/vi` (và en). Script chỉ điều chỉnh khóa token/onboarding cũ; không sửa codecash/.
