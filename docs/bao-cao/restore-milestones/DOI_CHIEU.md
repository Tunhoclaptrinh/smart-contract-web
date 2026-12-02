# Đối chiếu khôi phục milestones

Baseline: `879fdc4` (`origin/main`). Nguồn cũ chỉ đọc: `../codecash/apps/web/src/features/milestones`.

| Tệp cũ → mới (cùng tên dưới `src/features/milestones`) | Dòng cũ | Dòng mới trước | Trạng thái trước | Giữ từ bản mới |
| --- | ---: | ---: | --- | --- |
| `components/AcceptancePanel.tsx` | 148 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/AmendmentsPanel.tsx` | 485 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/AmountsPanel.tsx` | 119 | 21 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/ConditionsPanel.tsx` | 135 | 24 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/ContractLifecycleSteps.tsx` | 92 | 31 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/DecisionBanner.tsx` | 237 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/DecisionEventTable.tsx` | 153 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/DecisionTrace.tsx` | 74 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/EvidenceDocumentLink.tsx` | 71 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/EvidenceViewer.tsx` | 172 | 76 | có, cần đối chiếu từng khối | GIỮ hành vi bản mới; hợp nhất khung cũ khi thiếu; API thật, Money, quyền, 390 px, test |
| `components/ExceptionPanel.tsx` | 205 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/HistoryPanel.tsx` | 52 | 33 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/InvoiceFormModal.tsx` | 146 | 105 | có, cần đối chiếu từng khối | GIỮ hành vi bản mới; hợp nhất khung cũ khi thiếu; API thật, Money, quyền, 390 px, test |
| `components/LiquidationPanel.tsx` | 278 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/MilestoneDecision.module.css` | 324 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/MilestoneJourney.module.css` | 110 | 110 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/MilestoneJourney.tsx` | 218 | 131 | có, cần đối chiếu từng khối | GIỮ hành vi bản mới; hợp nhất khung cũ khi thiếu; API thật, Money, quyền, 390 px, test |
| `components/PaymentInstructionPanel.tsx` | 182 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/PdfTile.module.css` | 49 | 49 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/PdfTile.tsx` | 16 | 14 | có, cần đối chiếu từng khối | GIỮ hành vi bản mới; hợp nhất khung cũ khi thiếu; API thật, Money, quyền, 390 px, test |
| `components/PendingItems.tsx` | 621 | 24 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/ReplayPanel.tsx` | 150 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/RulesPanel.tsx` | 136 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `components/SmartContractPanel.module.css` | 34 | 34 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/SmartContractPanel.tsx` | 341 | 44 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `components/VariablesPanel.tsx` | 49 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `hooks/useApiErrorMessage.ts` | 15 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `lib/dates.ts` | 11 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `lib/display.ts` | 10 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `pages/ContractDetailPage.module.css` | 408 | 436 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `pages/ContractDetailPage.tsx` | 1116 | 367 | có, cần đối chiếu từng khối | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `pages/EvidenceSubmissionPage.module.css` | 153 | 153 | đủ CSS nguyên văn | API thật; quyền; i18n; a11y; trạng thái lỗi; tiền nguyên đồng; test hiện có |
| `pages/EvidenceSubmissionPage.tsx` | 554 | 396 | có, cần đối chiếu từng khối | GIỮ hành vi bản mới; hợp nhất khung cũ khi thiếu; API thật, Money, quyền, 390 px, test |
| `pages/MilestoneDecisionPage.tsx` | 151 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `pages/PaymentApprovalPage.module.css` | 177 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `pages/PaymentApprovalPage.tsx` | 437 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `pages/TaskInboxPage.module.css` | 28 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
| `pages/TaskInboxPage.tsx` | 611 | 100 | có, cần đối chiếu từng khối | GIỮ hành vi bản mới; hợp nhất khung cũ khi thiếu; API thật, Money, quyền, 390 px, test |
| `types.ts` | 14 | 0 | thiếu | nối API thật nếu có; capability khi endpoint thiếu |
