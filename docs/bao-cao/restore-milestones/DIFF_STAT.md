# Diff stat từng tệp đối chiếu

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
