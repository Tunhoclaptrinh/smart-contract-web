# Checklist khôi phục hợp đồng / mốc

| Khu vực | Kết quả | Giữ từ bản mới / nguồn dữ liệu |
| --- | --- | --- |
| Breadcrumb, trạng thái, tác vụ, bố cục, document split/drawer, CSS module | Chép khung cũ | Route execution; heading có code + title; native button/focus; 404/RFC 9457. Xác minh chưa có route nên giữ nút nhưng chặn |
| Chín tab: tài liệu, mốc, thông minh, hồ sơ/sự kiện, lịch sử, ký, phụ lục, thanh lý, người tham gia | Giữ đủ | Tab/count chưa có model báo dấu gạch, không giả số 0 |
| Tổng quan thanh toán: giá trị, đủ chi, phạt, giữ, từ chối, đã chuyển, thanh tỷ lệ | Giữ đủ hàng/khung | Money từ valueVnd; tiền quyết định/thanh toán null, báo chưa khả dụng; không suy từ status |
| Điều khoản: hai bên, policy, thời gian, phạt/grace/cap, kỳ hạn chi/lãi, workflow, ruleSet | Giữ khung + tên bên từ BTL | GET execution + GET contract. Binding bộ luật đã ký ưu tiên so với điều khoản soạn |
| Timeline: rail/marker, trạng thái, hạn, tiền, lý do, yêu cầu, chờ ai, hành động, truy vết | Giữ khung cũ | pending thật; không chế quyết định/actor/quorum. CTA submit/approve/dispute kiểm quyền ma trận |
| Bộ lọc tất cả/cần xử lý/đã xong + số đếm, mở/thu tất cả | Giữ đủ | Đã xác nhận với người dùng: done chỉ COMPLETED/REJECTED; dùng nhãn BTL phù hợp hành vi |
| Tìm kiếm deferred, bảng ảo ≥200, Profiler | Giữ từ BTL | Trên 3 mốc ban đầu đóng như BTL; mở tất cả chỉ các mốc đang lọc. Test 1000 mốc được giữ và chỉ cập nhật nhãn theo UI cũ |
| Journey, InvoiceFormModal, EvidenceSubmissionPage, ExecutionsPage, TaskInboxPage, EvidenceViewer, PdfTile | Giữ hành vi hiện có | Journey giữ tính trạng thái/quyền/CSS; nối thêm link truy vết/duyệt chi theo quyền. Evidence/approval/rejection/invoice đang chạy giữ nguyên |
| Amounts, Conditions, PendingItems, History, Lifecycle | Chép đầy đủ + hợp nhất | Các Execution* giữ model/API hiện tại; bản đầy đủ chỉ dùng khi có đúng read model; PendingCard BTL không bị ghi đè |
| SmartContract: binding + engine + clauses/rules | Giữ đủ khung cũ | Binding ruleSet ID/version, SHA-256, sealedAt thật từ execution; engine/digest chi tiết chưa có API |
| Hồ sơ/sự kiện: thời gian, người ghi, loại/trạng thái, mốc, ghi chú, tài liệu, mở rộng metadata | Giữ đủ cột/bộ lọc/sort/phân trang | GET evidence mỗi mốc, tối đa 8 request đồng thời; actor chưa có hiển thị chưa có dữ liệu; EvidenceViewer hiện có; không tuyên bố đã xác minh |
| Lịch sử + lifecycle | Giữ đủ khung | Lịch sử thật theo milestone ID, giữ selector/retry/rỗng BTL; không dựng StatusChange/actor chưa có |
| Người tham gia, tổ chức, chức trách, bước ký | Giữ khung | Tên hai tổ chức thật; member chỉ có userId thì ghi rõ chưa có tên, không biến ID thành tên người |
| Phụ lục + form/modal + notices, thanh lý | Chép đầy đủ | Chưa có API/read model; tab giữ trạng thái chưa khả dụng, không gửi workflow request |
| Acceptance, Exception | Chép đầy đủ | Acceptance request chưa có; đề xuất ngoại lệ thật POST /milestones/:id/exceptions, quyền exceptions:propose, giữ nội dung sau lỗi 403/409 |
| DecisionBanner, DecisionTechnical, Rules, Variables, DecisionTrace, DecisionEventTable, Replay | Chép đầy đủ | Trang truy vết có permission/capability, full trace mở được; event columns còn đủ; replay bị chặn, không tạo evaluation mẫu |
| PaymentInstruction, PaymentApprovalPage | Chép đầy đủ | Chưa có approval preview/read model compatible; giữ frame và đưa người dùng về workspace evidence/approval hiện đang chạy |
| Tài liệu, preview/download, chữ ký | Chép các component/layout cũ trong feature | Các API contract-files/evidence-documents cũ không tồn tại ở BTL; query disabled, nút disabled. Không tạo file/hash/chữ ký giả |
| i18n vi/en | Giữ đầy đủ câu chữ cũ, đổi tiền thành đồng | Dữ liệu chữ cũ theo chunk route; chỉ nhãn capability nhỏ ở src/locales. Entry giảm từ 92.31 xuống 78.06 kB gzip; không tăng trần hoặc sửa nền |
| Test trước có sẵn | Giữ tất cả | Điều chỉnh nhãn timeline và bổ sung mock terms 404 cho legacy execution; không xóa/giảm assertion hiệu năng |

Có đầy đủ mã các panel chưa khả dụng. `legacyApi.ts` chỉ giữ chữ ký kiểu và ném FEATURE_UNAVAILABLE; không gọi URL workflow cũ hay trả response giả. Capabilities không được bật trước khi có hợp đồng API và adapter thật.

Các helper giao diện dùng cho workflow cũ (ContractSideLayout, ContractDocuments, ContractPreviewPane, WorkflowContext, PersonChip, DocumentPreview, PdfPageImage, DemoSignatureMarks) được chép nguyên vào components của feature, chỉnh import/API guard/i18n; không sửa src/shared hoặc packages. Mục tiêu chỉ dùng trong feature milestones, chưa đưa vào nền.

Bổ sung kiểm tra liên kết: audit tổng quát hoạt động; audit theo hợp đồng bị chặn vì màn audit hiện chưa nhận bộ lọc hợp đồng. Không thay đổi feature audit. Nút xác minh chưa có route nên giữ trạng thái chưa khả dụng.

Nút Cách dùng giữ drawer hướng dẫn BTL và link đầy đủ; trang truy vết/duyệt dùng hướng dẫn tác vụ. Test mở drawer được thêm, không sửa AppPage.
