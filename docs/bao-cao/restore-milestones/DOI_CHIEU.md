# Đối chiếu tệp cũ → mới: milestones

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
