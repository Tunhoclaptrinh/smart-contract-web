Khôi phục Chi tiết hợp đồng/mốc, truy vết và duyệt chi theo đầy đủ khung UI cũ, nối API BTL và giữ những hành vi mới. Target `main`, không merge. Phần thiếu read model giữ nguyên component/frame, báo chưa khả dụng; không dựng số tiền, quyết định, tên hoặc bộ luật.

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

[Ảnh cạnh nhau](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/ANH_DOI_CHIEU.md), [bảng đối chiếu từng file](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/DOI_CHIEU.md), [checklist](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/CHECKLIST.md), [diff stat từng file](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/DIFF_STAT.md), [mobile metrics](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/MOBILE.json), logs ở `logs/`.

Giữ toàn bộ test hiện có. Các test hiệu năng chỉ đổi nhãn UI/mock contract draft 404 theo khung cũ; ngưỡng, virtual table, deferred search, Profiler vẫn giữ. Các màn contracts/digitize/audit/quản trị quyền không sửa hành vi. EvidenceSubmissionPage, ExecutionsPage, TaskInboxPage, InvoiceFormModal, EvidenceViewer, PdfTile giữ nguyên mã hiện tại. MilestoneJourney giữ trạng thái/quyền, chỉ thêm liên kết theo quyền.

Công cụ screenshot dùng commit `1a9d6de` ở `core/screenshots-visible-targets` → `base`: sửa hit testing/đợi layout sau scroll, 5 test hồi quy +111 test nền =116/116 PASS. Không chỉnh cú pháp assertion/timeout hay ứng dụng để làm ảnh qua. Sau khi core được review/sync, chạy lại bằng pnpm screenshots trực tiếp. Hiện có thể dùng runner từ worktree core với scenario/output tuyệt đối.

**CI GitHub chưa chạy, chưa push/chưa mở PR:** phiên không có gh/ssh/GitHub token/credential helper. Không có Docker; ảnh mới dùng fixture HTTP có nhãn và hình dạng DTO thực tế, không phải E2E backend hay bằng chứng backend phân quyền. Fixture chỉ có trong công cụ test; production không import. Ảnh cũ chạy build/API cũ trên bản sao dữ liệu ngoài repo nguồn; không chỉnh codecash/. Chưa xác nhận E2E stack thật.

Xung đột đã được người dùng xác nhận: filter đã xong giữ phân loại BTL COMPLETED/REJECTED. Binding execution đã ký là nguồn bộ luật ưu tiên. [API còn thiếu](https://github.com/Tunhoclaptrinh/smart-contract-web/blob/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/API_THIEU.md) liệt kê khả năng chưa thể bật; không mock dữ liệu trong application.

<details>
<summary>Đối chiếu từng file và giữ từ bản mới</summary>


Baseline `879fdc4`; số dòng là trước/sau khi hợp nhất. Mọi tệp cùng tên đã diff trước khi chép. Mã cũ chỉ đọc.

| Tệp dưới `features/milestones` | Dòng cũ | BTL trước | BTL sau | Trạng thái / lý do | Giữ từ bản mới |
| --- | ---: | ---: | ---: | --- | --- |
| `components/AcceptancePanel.tsx` | 148 | 0 | 163 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/AmendmentsPanel.tsx` | 485 | 0 | 503 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/AmountsPanel.tsx` | 119 | 21 | 138 | chép khung, đổi API/tiền/quyền/i18n | ExecutionAmounts: plannedVnd thật qua Money; không suy diễn tiền được chi/phạt |
| `components/ConditionsPanel.tsx` | 135 | 24 | 155 | chép khung, đổi API/tiền/quyền/i18n | ExecutionConditions + PendingCard: trạng thái điều kiện thật, nhãn i18n |
| `components/ContractLifecycleSteps.tsx` | 92 | 31 | 116 | chép khung, đổi API/tiền/quyền/i18n | ExecutionLifecycle: lifecycle và thời điểm seal thật; không dựng lịch sử chi tiết chưa có |
| `components/DecisionBanner.tsx` | 237 | 0 | 252 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/DecisionEventTable.tsx` | 153 | 0 | 177 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/DecisionTrace.tsx` | 74 | 0 | 117 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/EvidenceDocumentLink.tsx` | 71 | 0 | 103 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/EvidenceViewer.tsx` | 172 | 76 | 76 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ hành vi, CSS, API thật, a11y/390 px và test hiện có; drawer cũ chép riêng EvidenceViewerButton khi cần |
| `components/ExceptionPanel.tsx` | 205 | 0 | 228 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/HistoryPanel.tsx` | 52 | 33 | 72 | chép khung, đổi API/tiền/quyền/i18n | ExecutionHistory: GET history theo milestone ID, trạng thái rỗng/lỗi hiện có |
| `components/InvoiceFormModal.tsx` | 146 | 105 | 105 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `components/LiquidationPanel.tsx` | 278 | 0 | 287 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/MilestoneDecision.module.css` | 324 | 0 | 324 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/MilestoneJourney.module.css` | 110 | 110 | 110 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `components/MilestoneJourney.tsx` | 218 | 131 | 141 | giữ BTL, thêm link truy vết/duyệt theo quyền | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `components/PaymentInstructionPanel.tsx` | 182 | 0 | 195 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/PdfTile.module.css` | 49 | 49 | 49 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `components/PdfTile.tsx` | 16 | 14 | 14 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `components/PendingItems.tsx` | 621 | 24 | 647 | chép khung, đổi API/tiền/quyền/i18n | PendingCard BTL nguyên hành vi; card đầy đủ cũ mang tên DetailedPendingCard |
| `components/ReplayPanel.tsx` | 150 | 0 | 155 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/RulesPanel.tsx` | 136 | 0 | 148 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/SmartContractPanel.module.css` | 34 | 34 | 34 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `components/SmartContractPanel.tsx` | 341 | 44 | 395 | chép khung, đổi API/tiền/quyền/i18n | ExecutionBinding: ruleSet ID/version, SHA-256, sealedAt thật; gói ký là nguồn ưu tiên |
| `components/VariablesPanel.tsx` | 49 | 0 | 61 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `hooks/useApiErrorMessage.ts` | 15 | 0 | 22 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `lib/dates.ts` | 11 | 0 | 11 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `lib/display.ts` | 10 | 0 | 10 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/ContractDetailPage.module.css` | 408 | 436 | 436 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/ContractDetailPage.tsx` | 1116 | 367 | 1396 | chép khung, đổi API/tiền/quyền/i18n | executionQuery; Money; tìm kiếm deferred; bảng ảo ≥200 + Profiler; 404; điều hướng execution; filter done COMPLETED/REJECTED (đã xác nhận); focus/native button; tên mốc API |
| `pages/EvidenceSubmissionPage.module.css` | 153 | 153 | 153 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `pages/EvidenceSubmissionPage.tsx` | 554 | 396 | 396 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `pages/MilestoneDecisionPage.tsx` | 151 | 0 | 167 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/PaymentApprovalPage.module.css` | 177 | 0 | 177 | đủ, nguyên văn | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/PaymentApprovalPage.tsx` | 437 | 0 | 447 | chép khung, đổi API/tiền/quyền/i18n | Money/chuỗi đồng nguyên; API thật nếu có; i18n; quyền; lỗi RFC 9457 |
| `pages/TaskInboxPage.module.css` | 28 | 0 | 0 | bỏ có lý do: giữ nguyên TaskInboxPage BTL theo yêu cầu, không import CSS bố cục task cũ | Toàn bộ giao diện/tác vụ/quyền/test TaskInboxPage hiện tại được giữ |
| `pages/TaskInboxPage.tsx` | 611 | 100 | 100 | giữ bản BTL theo yêu cầu, không chép đè hành vi mới | Toàn bộ bản hiện tại và mọi test; tích hợp vào khung cũ |
| `types.ts` | 14 | 0 | 51 | chép khung, đổi API/tiền/quyền/i18n | Kiểu API execution/draft giữ riêng; kiểu trình bày cũ đổi trường tiền sang Vnd |

Các phần bổ sung chỉ có ở BTL (api.ts, test, test fixture, công cụ chụp, các Execution* để giữ hành vi) được giữ; không xóa test. Xem CHECKLIST.md cho từng cột/tab/panel và nguồn dữ liệu.

Các phụ thuộc giao diện cũ nằm ngoài feature đã chép vào feature này: `ContractDocuments`, `ContractSideLayout` (+CSS), `ContractPreviewPane` (+CSS), `WorkflowContext` (+CSS), `PersonChip` (+CSS), `DocumentPreview`, `PdfPageImage`, `DemoSignatureMarks`, `GuideButton`. GuideButton dùng hướng dẫn/Drawer/CSS hiện có của BTL, không sửa AppPage nền. `EvidenceViewer` cũ được giữ riêng dưới tên `EvidenceViewerButton`; EvidenceViewer BTL không đổi. `ExecutionAmounts/Conditions/History/Lifecycle/Binding` giữ phần triển khai BTL trong các panel đầy đủ cũ.

| Nguồn ngoài feature (dưới apps/web/src) | Đích (dưới src/features/milestones) | Dòng cũ/mới | Trạng thái | Giữ từ bản mới |
| --- | --- | ---: | --- | --- |
| `features/milestones/components/EvidenceViewer.tsx` | `components/EvidenceViewerButton.tsx` | 172/169 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `guide/GuideButton.tsx` | `components/GuideButton.tsx` | 40/40 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/ContractDocuments.tsx` | `components/ContractDocuments.tsx` | 72/88 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/ContractPreviewPane.module.css` | `components/ContractPreviewPane.module.css` | 11/11 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/ContractPreviewPane.tsx` | `components/ContractPreviewPane.tsx` | 208/213 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/ContractSideLayout.module.css` | `components/ContractSideLayout.module.css` | 18/18 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/ContractSideLayout.tsx` | `components/ContractSideLayout.tsx` | 82/82 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/DemoSignatureMarks.tsx` | `components/DemoSignatureMarks.tsx` | 308/308 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/DocumentPreview.tsx` | `components/DocumentPreview.tsx` | 172/172 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/PdfPageImage.tsx` | `components/PdfPageImage.tsx` | 89/89 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/PersonChip.module.css` | `components/PersonChip.module.css` | 72/72 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/PersonChip.tsx` | `components/PersonChip.tsx` | 61/61 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/WorkflowContext.module.css` | `components/WorkflowContext.module.css` | 6/6 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |
| `shared/ui/WorkflowContext.tsx` | `components/WorkflowContext.tsx` | 7/7 | chép đầy đủ; đổi import/API/tiền/i18n; capability nếu thiếu | Không sửa nền; giữ viewer/PDF/hướng dẫn BTL và quyền thật |

</details>

<details>
<summary>Checklist từng khối</summary>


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

</details>

<details>
<summary>Ảnh cũ/mới cạnh nhau</summary>


Ảnh tham chiếu chạy bản build cũ với bản sao DB độc lập (CT0104); ảnh BTL chạy HTTP fixture thực tế hình dạng API (`c-1`). Hai bộ dữ liệu khác nhau: so bố cục/chức năng, không so số tiền. Fixture chỉ trong tools test, không vào application bundle. Đây không phải E2E backend.

## vi — 1280 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-03-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-04-milestones.png) |
| smart | ![cũ smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-06-smart.png) | ![BTL smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-10-smart.png) |
| events | ![cũ events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-08-events.png) | ![BTL events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-13-events.png) |
| history | ![cũ history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-10-history.png) | ![BTL history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-17-history.png) |
| participants | ![cũ participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-13-participants.png) | ![BTL participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-21-participants.png) |
| amendments | ![cũ amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-15-amendments.png) | ![BTL amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-24-amendments.png) |
| liquidation | ![cũ liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-17-liquidation.png) | ![BTL liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-27-liquidation.png) |
| decision | ![cũ decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-19-decision.png) | ![BTL decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-32-decision.png) |
| approval | ![cũ approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-21-approval.png) | ![BTL approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-1280-35-approval.png) |

## vi — 390 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-03-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-04-milestones.png) |
| smart | ![cũ smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-06-smart.png) | ![BTL smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-10-smart.png) |
| events | ![cũ events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-08-events.png) | ![BTL events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-13-events.png) |
| history | ![cũ history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-10-history.png) | ![BTL history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-17-history.png) |
| participants | ![cũ participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-13-participants.png) | ![BTL participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-21-participants.png) |
| amendments | ![cũ amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-15-amendments.png) | ![BTL amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-24-amendments.png) |
| liquidation | ![cũ liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-17-liquidation.png) | ![BTL liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-27-liquidation.png) |
| decision | ![cũ decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-19-decision.png) | ![BTL decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-32-decision.png) |
| approval | ![cũ approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-21-approval.png) | ![BTL approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/vi/restore-milestones-vi-390-35-approval.png) |

## en — 1280 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-03-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-04-milestones.png) |
| smart | ![cũ smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-06-smart.png) | ![BTL smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-10-smart.png) |
| events | ![cũ events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-08-events.png) | ![BTL events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-13-events.png) |
| history | ![cũ history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-10-history.png) | ![BTL history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-17-history.png) |
| participants | ![cũ participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-13-participants.png) | ![BTL participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-21-participants.png) |
| amendments | ![cũ amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-15-amendments.png) | ![BTL amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-24-amendments.png) |
| liquidation | ![cũ liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-17-liquidation.png) | ![BTL liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-27-liquidation.png) |
| decision | ![cũ decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-19-decision.png) | ![BTL decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-32-decision.png) |
| approval | ![cũ approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-1280-21-approval.png) | ![BTL approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-1280-35-approval.png) |

## en — 390 px

| Màn | Cũ | Khôi phục |
| --- | --- | --- |
| milestones | ![cũ milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-03-milestones.png) | ![BTL milestones](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-04-milestones.png) |
| smart | ![cũ smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-06-smart.png) | ![BTL smart](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-10-smart.png) |
| events | ![cũ events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-08-events.png) | ![BTL events](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-13-events.png) |
| history | ![cũ history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-10-history.png) | ![BTL history](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-17-history.png) |
| participants | ![cũ participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-13-participants.png) | ![BTL participants](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-21-participants.png) |
| amendments | ![cũ amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-15-amendments.png) | ![BTL amendments](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-24-amendments.png) |
| liquidation | ![cũ liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-17-liquidation.png) | ![BTL liquidation](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-27-liquidation.png) |
| decision | ![cũ decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-19-decision.png) | ![BTL decision](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-32-decision.png) |
| approval | ![cũ approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/reference/en/milestones-old-reference-en-390-21-approval.png) | ![BTL approval](https://raw.githubusercontent.com/Tunhoclaptrinh/smart-contract-web/feat/tv1-restore-milestones/docs/bao-cao/restore-milestones/anh/restored/en/restore-milestones-en-390-35-approval.png) |

</details>

<details>
<summary>Diff stat từng file</summary>


Lệnh mỗi mục: `git diff --no-index --stat <tệp nguồn cũ> <tệp đích>`. Exit 1 nghĩa là có khác biệt. Tệp BTL được bảo vệ vẫn được đối chiếu, không chép đè.

### `components/AcceptancePanel.tsx`

```text
.../milestones/components/AcceptancePanel.tsx       | 21 ++++++++++++++++++---
 1 file changed, 18 insertions(+), 3 deletions(-)
```

### `components/AmendmentsPanel.tsx`

```text
.../milestones/components/AmendmentsPanel.tsx      | 26 ++++++++++++++++++----
 1 file changed, 22 insertions(+), 4 deletions(-)
```

### `components/AmountsPanel.tsx`

```text
.../milestones/components/AmountsPanel.tsx         | 41 ++++++++++++++++------
 1 file changed, 30 insertions(+), 11 deletions(-)
```

### `components/ConditionsPanel.tsx`

```text
.../milestones/components/ConditionsPanel.tsx      | 24 ++++++++++++++++++++--
 1 file changed, 22 insertions(+), 2 deletions(-)
```

### `components/ContractLifecycleSteps.tsx`

```text
.../components/ContractLifecycleSteps.tsx          | 32 +++++++++++++++++++---
 1 file changed, 28 insertions(+), 4 deletions(-)
```

### `components/DecisionBanner.tsx`

```text
.../milestones/components/DecisionBanner.tsx       | 37 +++++++++++++++-------
 1 file changed, 26 insertions(+), 11 deletions(-)
```

### `components/DecisionEventTable.tsx`

```text
.../milestones/components/DecisionEventTable.tsx   | 28 ++++++++++++++++++++--
 1 file changed, 26 insertions(+), 2 deletions(-)
```

### `components/DecisionTrace.tsx`

```text
.../milestones/components/DecisionTrace.tsx        | 47 +++++++++++++++++++++-
 1 file changed, 45 insertions(+), 2 deletions(-)
```

### `components/EvidenceDocumentLink.tsx`

```text
.../milestones/components/EvidenceDocumentLink.tsx | 42 +++++++++++++++++++---
 1 file changed, 37 insertions(+), 5 deletions(-)
```

### `components/EvidenceViewer.tsx`

```text
.../milestones/components/EvidenceViewer.tsx       | 228 ++++++---------------
 1 file changed, 66 insertions(+), 162 deletions(-)
```

### `components/ExceptionPanel.tsx`

```text
.../milestones/components/ExceptionPanel.tsx       | 29 +++++++++++++++++++---
 1 file changed, 26 insertions(+), 3 deletions(-)
```

### `components/HistoryPanel.tsx`

```text
.../milestones/components/HistoryPanel.tsx         | 24 ++++++++++++++++++++--
 1 file changed, 22 insertions(+), 2 deletions(-)
```

### `components/InvoiceFormModal.tsx`

```text
.../milestones/components/InvoiceFormModal.tsx     | 185 ++++++++-------------
 1 file changed, 72 insertions(+), 113 deletions(-)
```

### `components/LiquidationPanel.tsx`

```text
.../milestones/components/LiquidationPanel.tsx     | 33 ++++++++++++++--------
 1 file changed, 21 insertions(+), 12 deletions(-)
```

### `components/MilestoneDecision.module.css`

```text
0 files changed (identical)
```

### `components/MilestoneJourney.module.css`

```text
0 files changed (identical)
```

### `components/MilestoneJourney.tsx`

```text
.../milestones/components/MilestoneJourney.tsx     | 221 +++++++--------------
 1 file changed, 72 insertions(+), 149 deletions(-)
```

### `components/PaymentInstructionPanel.tsx`

```text
.../components/PaymentInstructionPanel.tsx         | 27 ++++++++++++++++------
 1 file changed, 20 insertions(+), 7 deletions(-)
```

### `components/PdfTile.module.css`

```text
0 files changed (identical)
```

### `components/PdfTile.tsx`

```text
.../src/features/milestones/components/PdfTile.tsx                  | 6 ++----
 1 file changed, 2 insertions(+), 4 deletions(-)
```

### `components/PendingItems.tsx`

```text
.../milestones/components/PendingItems.tsx         | 40 ++++++++++++++++++----
 1 file changed, 33 insertions(+), 7 deletions(-)
```

### `components/ReplayPanel.tsx`

```text
.../features/milestones/components/ReplayPanel.tsx    | 19 ++++++++++++-------
 1 file changed, 12 insertions(+), 7 deletions(-)
```

### `components/RulesPanel.tsx`

```text
.../src/features/milestones/components/RulesPanel.tsx  | 18 +++++++++++++++---
 1 file changed, 15 insertions(+), 3 deletions(-)
```

### `components/SmartContractPanel.module.css`

```text
0 files changed (identical)
```

### `components/SmartContractPanel.tsx`

```text
.../milestones/components/SmartContractPanel.tsx   | 78 ++++++++++++++++++----
 1 file changed, 66 insertions(+), 12 deletions(-)
```

### `components/VariablesPanel.tsx`

```text
.../features/milestones/components/VariablesPanel.tsx    | 16 ++++++++++++++--
 1 file changed, 14 insertions(+), 2 deletions(-)
```

### `hooks/useApiErrorMessage.ts`

```text
.../milestones/hooks/useApiErrorMessage.ts         | 23 ++++++++++++++--------
 1 file changed, 15 insertions(+), 8 deletions(-)
```

### `lib/dates.ts`

```text
0 files changed (identical)
```

### `lib/display.ts`

```text
0 files changed (identical)
```

### `pages/ContractDetailPage.module.css`

```text
.../milestones/pages/ContractDetailPage.module.css | 28 ++++++++++++++++++++++
 1 file changed, 28 insertions(+)
```

### `pages/ContractDetailPage.tsx`

```text
.../milestones/pages/ContractDetailPage.tsx        | 784 ++++++++++++++-------
 1 file changed, 532 insertions(+), 252 deletions(-)
```

### `pages/EvidenceSubmissionPage.module.css`

```text
0 files changed (identical)
```

### `pages/EvidenceSubmissionPage.tsx`

```text
.../milestones/pages/EvidenceSubmissionPage.tsx    | 866 +++++++++------------
 1 file changed, 354 insertions(+), 512 deletions(-)
```

### `pages/MilestoneDecisionPage.tsx`

```text
.../milestones/pages/MilestoneDecisionPage.tsx     | 32 ++++++++++++++++------
 1 file changed, 24 insertions(+), 8 deletions(-)
```

### `pages/PaymentApprovalPage.module.css`

```text
0 files changed (identical)
```

### `pages/PaymentApprovalPage.tsx`

```text
.../milestones/pages/PaymentApprovalPage.tsx       | 52 +++++++++++++---------
 1 file changed, 31 insertions(+), 21 deletions(-)
```

### `pages/TaskInboxPage.tsx`

```text
.../features/milestones/pages/TaskInboxPage.tsx    | 691 +++------------------
 1 file changed, 90 insertions(+), 601 deletions(-)
```

### `types.ts`

```text
.../src/features/milestones/types.ts               | 65 +++++++++++++++++-----
 1 file changed, 51 insertions(+), 14 deletions(-)
```

### Toàn thư mục

```text
.../src/features/milestones/api.test.ts}           | 164 ++++
 .../src/features/milestones/api.ts}                | 309 ++++++++
 .../milestones/components/AcceptancePanel.tsx      |  21 +-
 .../milestones/components/AmendmentsPanel.tsx      |  26 +-
 .../milestones/components/AmountsPanel.tsx         |  41 +-
 .../milestones/components/ConditionsPanel.tsx      |  24 +-
 .../milestones/components/ContractDocuments.tsx}   |  88 +++
 .../components/ContractLifecycleSteps.tsx          |  32 +-
 .../components/ContractPreviewPane.module.css}     |  11 +
 .../milestones/components/ContractPreviewPane.tsx} | 213 +++++
 .../components/ContractSideLayout.module.css}      |  18 +
 .../milestones/components/ContractSideLayout.tsx}  |  82 ++
 .../milestones/components/DecisionBanner.tsx       |  37 +-
 .../milestones/components/DecisionEventTable.tsx   |  28 +-
 .../milestones/components/DecisionTrace.tsx        |  47 +-
 .../milestones/components/DemoSignatureMarks.tsx}  | 308 ++++++++
 .../milestones/components/DocumentPreview.tsx}     | 172 ++++
 .../milestones/components/EvidenceDocumentLink.tsx |  42 +-
 .../milestones/components/EvidenceViewer.tsx       | 228 ++----
 .../components/EvidenceViewerButton.tsx}           | 169 ++++
 .../milestones/components/ExceptionPanel.tsx       |  29 +-
 .../milestones/components/ExecutionAmounts.tsx}    |  21 +
 .../milestones/components/ExecutionBinding.tsx}    |  44 ++
 .../milestones/components/ExecutionConditions.tsx} |  24 +
 .../milestones/components/ExecutionHistory.tsx}    |  33 +
 .../milestones/components/ExecutionLifecycle.tsx}  |  31 +
 .../milestones/components/GuideButton.tsx}         |  40 +
 .../milestones/components/HistoryPanel.tsx         |  24 +-
 .../milestones/components/InvoiceFormModal.tsx     | 185 ++---
 .../milestones/components/LiquidationPanel.tsx     |  33 +-
 .../components/LiveExceptionPanel.test.tsx}        |  87 +++
 .../milestones/components/LiveExceptionPanel.tsx}  |  58 ++
 .../milestones/components/MilestoneJourney.tsx     | 221 ++----
 .../components/PaymentInstructionPanel.tsx         |  27 +-
 .../milestones/components/PdfPageImage.tsx}        |  89 +++
 .../src/features/milestones/components/PdfTile.tsx |   6 +-
 .../milestones/components/PendingItems.tsx         |  40 +-
 .../milestones/components/PersonChip.module.css}   |  72 ++
 .../features/milestones/components/PersonChip.tsx} |  61 ++
 .../features/milestones/components/ReplayPanel.tsx |  19 +-
 .../features/milestones/components/RulesPanel.tsx  |  18 +-
 .../milestones/components/SmartContractPanel.tsx   |  78 +-
 .../milestones/components/UnavailablePanel.tsx}    |  31 +
 .../milestones/components/UnavailableWorkflow.tsx} |  93 +++
 .../milestones/components/VariablesPanel.tsx       |  16 +-
 .../components/WorkflowContext.module.css}         |   6 +
 .../milestones/components/WorkflowContext.tsx}     |   7 +
 .../milestones/components/WorkflowJourney.tsx}     |  23 +
 .../milestones/hooks/useApiErrorMessage.test.tsx}  |  47 ++
 .../milestones/hooks/useApiErrorMessage.ts         |  23 +-
 .../src/features/milestones/i18n.ts}               |   8 +
 .../src/features/milestones/legacyApi.ts}          |  98 +++
 .../src/features/milestones/lib/detail.test.ts}    | 109 +++
 .../src/features/milestones/lib/detail.ts}         | 172 ++++
 .../src/features/milestones/locales/en.json}       | 819 +++++++++++++++++++
 .../src/features/milestones/locales/vi.json}       | 819 +++++++++++++++++++
 .../milestones/pages/ContractDetailPage.module.css |  28 +
 .../milestones/pages/ContractDetailPage.tsx        | 784 +++++++++++++------
 .../milestones/pages/EvidenceSubmissionPage.tsx    | 866 +++++++++------------
 .../milestones/pages/ExecutionsPage.module.css}    |  19 +
 .../features/milestones/pages/ExecutionsPage.tsx}  | 102 +++
 .../milestones/pages/MilestoneActionPage.tsx}      |   1 +
 .../milestones/pages/MilestoneDecisionPage.tsx     |  32 +-
 .../milestones/pages/PaymentApprovalPage.tsx       |  52 +-
 .../pages/TaskInboxPage.module.css => dev/null}    |  28 -
 .../features/milestones/pages/TaskInboxPage.tsx    | 691 +++-------------
 .../milestones/pages/executionPages.test.tsx}      | 377 +++++++++
 .../milestones/pages/restoredDetail.test.tsx}      | 150 ++++
 .../milestones/pages/restoredWorkflow.test.tsx}    | 110 +++
 .../src/features/milestones/test/fixtures.ts}      |  71 ++
 .../features/milestones/tools/visual-server.mjs}   | 434 +++++++++++
 .../src/features/milestones/types.ts               |  65 +-
 72 files changed, 7410 insertions(+), 1971 deletions(-)
```

### `features/milestones/components/EvidenceViewer.tsx` → `components/EvidenceViewerButton.tsx`

```text
.../components/EvidenceViewerButton.tsx}           | 41 ++++++++++------------
 1 file changed, 19 insertions(+), 22 deletions(-)
```

### `guide/GuideButton.tsx` → `components/GuideButton.tsx`

```text
.../src/features/milestones/components}/GuideButton.tsx             | 6 +++---
 1 file changed, 3 insertions(+), 3 deletions(-)
```

### `shared/ui/ContractDocuments.tsx` → `components/ContractDocuments.tsx`

```text
.../milestones/components}/ContractDocuments.tsx   | 24 ++++++++++++++++++----
 1 file changed, 20 insertions(+), 4 deletions(-)
```

### `shared/ui/ContractPreviewPane.module.css` → `components/ContractPreviewPane.module.css`

```text
0 files changed (identical)
```

### `shared/ui/ContractPreviewPane.tsx` → `components/ContractPreviewPane.tsx`

```text
.../milestones/components}/ContractPreviewPane.tsx        | 15 ++++++++++-----
 1 file changed, 10 insertions(+), 5 deletions(-)
```

### `shared/ui/ContractSideLayout.module.css` → `components/ContractSideLayout.module.css`

```text
0 files changed (identical)
```

### `shared/ui/ContractSideLayout.tsx` → `components/ContractSideLayout.tsx`

```text
.../src/features/milestones/components}/ContractSideLayout.tsx        | 4 ++--
 1 file changed, 2 insertions(+), 2 deletions(-)
```

### `shared/ui/DemoSignatureMarks.tsx` → `components/DemoSignatureMarks.tsx`

```text
0 files changed (identical)
```

### `shared/ui/DocumentPreview.tsx` → `components/DocumentPreview.tsx`

```text
.../src/features/milestones/components}/DocumentPreview.tsx           | 4 ++--
 1 file changed, 2 insertions(+), 2 deletions(-)
```

### `shared/ui/PdfPageImage.tsx` → `components/PdfPageImage.tsx`

```text
.../src/features/milestones/components}/PdfPageImage.tsx                | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
```

### `shared/ui/PersonChip.module.css` → `components/PersonChip.module.css`

```text
0 files changed (identical)
```

### `shared/ui/PersonChip.tsx` → `components/PersonChip.tsx`

```text
.../src/features/milestones/components}/PersonChip.tsx                  | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
```

### `shared/ui/WorkflowContext.module.css` → `components/WorkflowContext.module.css`

```text
0 files changed (identical)
```

### `shared/ui/WorkflowContext.tsx` → `components/WorkflowContext.tsx`

```text
0 files changed (identical)
```

</details>

# Nguồn dữ liệu và khả năng còn thiếu

Dùng thật: GET /executions/:contractId, GET /contracts/:id, GET /milestones/:id/evidence, GET /milestones/:id/history; POST /milestones/:id/exceptions. GET evidence/history đã có trong controller execution mặc dù OpenAPI sibling còn thiếu mục GET tương ứng. Backend không được sửa trong PR này.

Các khoản thiếu sau được giữ UI + thông báo chưa khả dụng:

- Read model MilestoneDetail: evaluation đã lưu, rule results, rule version/digest, variables, evidence classification, status changes, responsible people, vote preview. Decision mới công bố POST /evaluations; không gửi POST để giả thành màn đọc.
- Replay/timeline evaluations, verification bundle của engine. Không có GET tương ứng để kiểm lại lịch sử/decision bundle.
- ApprovalView/vote preview, payment instruction và retry delivery. Payment có GET/POST /payment-orders nhưng response không thay thế được ApprovalView/PaymentInstruction cũ; POST approvals/rejections trong workspace hiện tại giữ nguyên.
- API proposal/decision/withdrawal/list cho amendments, liquidation, acceptance requests; contract notices/canPropose flags.
- Tệp gốc/PDF preview hợp đồng, evidence download theo event; các /contract-files, /evidence-documents là URL cũ nên đều bị capability chặn. Execution binding chỉ có hash/thời điểm, không có documentId/PDF URL để tự dựng link tải.
- Lịch sử từng lượt ký + chức danh/email/người chịu trách nhiệm. Tên tổ chức lấy execution; memberId chỉ hiển thị như mã và nhãn thiếu tên.

Không gọi service identity để đoán tên. Không lấy mã tổ chức làm tên bên, không ruleSet default, không dựng metadata ký/decision/tiền.

Với execution legacy/demo không có hợp đồng soạn tương ứng, GET /contracts/:id có thể 404; lỗi đó không làm mất execution. Điều khoản không biết giữ trạng thái thiếu dữ liệu. Hợp đồng mới có signed binding dùng dữ liệu bộ luật đã đóng băng, ưu tiên hơn terms.

Route /contracts/:id của màn soạn/rà soát vẫn do contracts feature sở hữu. Chi tiết thực hiện giữ /execution/contracts/:contractId. Không đổi behavior contracts/digitize/audit/quản trị quyền.
