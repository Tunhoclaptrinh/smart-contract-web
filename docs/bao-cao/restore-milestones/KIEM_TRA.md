# Kết quả kiểm tra cục bộ — milestones

Ngày 2026-12-02, baseline `879fdc4`, commit triển khai `2cd859d`. Nhánh `feat/tv1-restore-milestones` → `main`; không merge. Commit bằng chứng tiếp theo chỉ thêm tài liệu, kịch bản, công cụ fixture và ảnh (milestones bổ sung hai route kiểm mobile).

| Kiểm tra | Trước | Sau |
| --- | --- | --- |
| pnpm test --maxWorkers=1 | 317/317, 51 tệp | 349/349, 56 tệp |
| Coverage: statements / branches / functions / lines | 97.11 / 90.79 / 97.46 / 97.44% | 97.22 / 91.95 / 97.63 / 97.56% |
| typecheck --force, lint, format:check | PASS | PASS |
| coverage, build, check:budget | PASS | PASS |
| Entry JS gzip / trần | ≤85 kB | 78.30 / 85 kB |
| check:base | PASS | PASS; không sửa nền trong feature |
| Kiểm mobile 390 px | 17 route; overflow 0 | 19 route; overflow 0, errorBoundary false, tinyButtons [] |
| Kịch bản screenshot | baseline mobile | 1280×800 và 390×844, vi/en, tham chiếu cũ + khôi phục + khách chưa đăng nhập đều PASS; 80 PNG |

Build thử ghép mã hai feature trong checkout detached riêng (không merge nhánh) cũng PASS, entry **78.63/85 kB gzip**; mọi budget giữ nguyên.

[Ảnh cạnh nhau](ANH_DOI_CHIEU.md), [bảng đối chiếu từng file](DOI_CHIEU.md), [checklist](CHECKLIST.md), [diff stat từng file](DIFF_STAT.md), [mobile metrics](MOBILE.json), logs ở `logs/`.

Giữ toàn bộ test hiện có. Các test hiệu năng chỉ đổi nhãn UI/mock contract draft 404 theo khung cũ; ngưỡng, virtual table, deferred search, Profiler vẫn giữ. Các màn contracts/digitize/audit/quản trị quyền không sửa hành vi. EvidenceSubmissionPage, ExecutionsPage, TaskInboxPage, InvoiceFormModal, EvidenceViewer, PdfTile giữ nguyên mã hiện tại. MilestoneJourney giữ trạng thái/quyền, chỉ thêm liên kết theo quyền.

Công cụ screenshot dùng commit `1a9d6de` ở `core/screenshots-visible-targets` → `base`: sửa hit testing/đợi layout sau scroll, 5 test hồi quy +111 test nền =116/116 PASS. Không chỉnh cú pháp assertion/timeout hay ứng dụng để làm ảnh qua. Sau khi core được review/sync, chạy lại bằng pnpm screenshots trực tiếp. Hiện có thể dùng runner từ worktree core với scenario/output tuyệt đối.

**CI GitHub chưa chạy, chưa push/chưa mở PR:** phiên không có gh/ssh/GitHub token/credential helper. Không có Docker; ảnh mới dùng fixture HTTP có nhãn và hình dạng DTO thực tế, không phải E2E backend hay bằng chứng backend phân quyền. Fixture chỉ có trong công cụ test; production không import. Ảnh cũ chạy build/API cũ trên bản sao dữ liệu ngoài repo nguồn; không chỉnh codecash/. Chưa xác nhận E2E stack thật.

Xung đột đã được người dùng xác nhận: filter đã xong giữ phân loại BTL COMPLETED/REJECTED. Binding execution đã ký là nguồn bộ luật ưu tiên. [API còn thiếu](API_THIEU.md) liệt kê khả năng chưa thể bật; không mock dữ liệu trong application.
