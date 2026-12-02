# Mở màn quyết định bằng API decision

Nhánh `feat/milestones-decision-live`, từ `origin/main` tại `a312d7d` sau khi fetch.
Không push, mở PR hoặc merge. Không thay đổi backend, phần nền, CSS module hay bộ luật ở trình duyệt.

## Hành vi và nguồn dữ liệu

- GET `/decisions/{milestoneId}` là nguồn quyết định, lý do, ba số tiền nguyên đồng, các fact,
  confidence/factors, cảnh báo pháp lý và metadata tái lập.
- GET `/decisions/{milestoneId}/trace` là nguồn vết luật/variables. Chỉ ghép trace khi khớp trace
  nhúng trong evaluation; nếu có lần chấm mới xen giữa hai request, giữ evaluation và yêu cầu tải lại.
- GET `/rule-sets` bổ sung định nghĩa/công thức. Chỉ nối bản PUBLISHED khớp cả ID, version và sha256;
  thiếu hoặc không khớp thì giữ outcome từ trace, các ô định nghĩa chưa có dữ liệu, không dùng luật mới thay.
- API client `platform`, TanStack Query, AbortSignal; kiểm `engine:read` trước các request decision.
  Route/frame vẫn giữ `contracts:read` như trước, người thiếu engine:read thấy thông báo thiếu quyền.
- Cache latest tách theo tài khoản/tổ chức; thu hồi engine:read hoặc backend trả 403 thì ẩn ngay bản đã cache.
- Chỉ 404 có code DECISION_NOT_FOUND là “mốc chưa được chấm”; 404 khác vẫn là lỗi. 403 thông báo
  thiếu quyền, 503 thông báo tạm thời và có thử lại. Lỗi trace/catalog không xoá banner đã đọc được.
- Dòng mốc và bước “chấm” lấy cùng query latest; trạng thái execution gốc, bộ lọc đã xong và các thao tác
  chứng cứ/phê duyệt/tranh chấp hiện có không bị thay bằng trạng thái suy từ decision.
- Không POST `/evaluations` từ mã web, không dựng facts, không chấm lại để mô phỏng một phiếu.

## Đã mở và còn khoá

| Khu vực | Kết quả |
| --- | --- |
| Banner, lý do và ba ô tiền | Đọc Evaluation; giữ màu, khung KeyFigures và đơn vị đồng |
| Điều kiện, fact chứng cứ/phê duyệt/tranh chấp | Đọc facts của lần chấm; không suy người chịu trách nhiệm hay vai trò còn thiếu |
| Tính tiền | Giữ các hàng và phần mở rộng; giá trị đã làm tròn từ API, exact là tỷ số riêng; không tính tiền/ngày/trần ở web |
| Bảng luật | Giữ nút mở/thu và bảy cột; metadata khớp version/hash, outcome từ trace |
| Phiên bản, SHA-256, confidence, legalWarning | Hiện dữ liệu decision; các hash dài ngắt dòng ở 390 px |
| Trace và variables | Giữ collapse, bảng biến và nhãn; biến tiền nguyên đồng dùng Money, không đổi triệu lần nữa |
| Bảng sự kiện | Giữ năm cột; hiện mã chứng cứ hợp lệ. Chưa có hồ sơ sự kiện đầy đủ để điền thời gian/người/tài liệu |
| Replay và lịch sử từng lần chấm | Còn khoá: chỉ có latest, chưa có timeline/replay endpoint |
| Approval preview, pending people, acceptance | Còn khoá; không tự mô phỏng hoặc dựng read model |
| Payment instruction/retry/transfer từ decision | Còn khoá. PaymentApprovalPage và luồng payment-orders hiện có giữ nguyên |
| Tệp hợp đồng, signing history, smart verification, amendments/liquidation | Giữ các capability và UI khoá như trước |
| Ngoại lệ đã nối execution | Giữ ExceptionPanel/LiveExceptionPanel hiện có; không đổi mutation/API của chúng |

Chỉ `capabilities.decisionDetail` đổi thành true; tất cả cờ khác giữ false.

## Bảng đối chiếu tệp

Các component/page giữ tên, khung JSX và CSS đã phục hồi từ cùng đường dẫn trong
`codecash/apps/web/src/features/milestones/`. Tên dưới đây tương đối với `src/features/milestones/`.

| Tệp cũ / phần đã phục hồi | Tệp thay đổi | Khác biệt và lý do | Giữ từ bản BTL mới |
| --- | --- | --- | --- |
| API domain/workflow cũ | api.ts, types.ts | DTO theo OpenAPI decision; GET latest/trace/rule-sets | platform, AbortSignal, chuỗi VND |
| Khóa read model cũ | legacyApi.ts | Chỉ mở decisionDetail | Mọi capability khác giữ nguyên |
| MilestoneDecisionPage | pages/MilestoneDecisionPage.tsx | Thay getMilestoneDetail chưa khả dụng bằng execution ID + các GET decision | Quyền, lỗi RFC 9457, workspace đang chạy |
| DecisionBanner | components/DecisionBanner.tsx | Facts/amounts thật; metadata kỹ thuật/confidence; preview/transfer không giả lập | Money, ma trận quyền, navigation hiện có |
| ConditionsPanel, AmountsPanel | components/ConditionsPanel.tsx, AmountsPanel.tsx | Facts/variables thật; giữ các hàng, chỗ thiếu ghi rõ | Tiền nguyên đồng, không tính nghiệp vụ ở web |
| RulesPanel | components/RulesPanel.tsx | Ghép định nghĩa theo ID/version/hash với outcome từ trace | Bảy cột, toggle, tooltip, cuộn bảng |
| DecisionTrace, DecisionEventTable, VariablesPanel | components/DecisionTrace.tsx, DecisionEventTable.tsx, VariablesPanel.tsx | Đọc trace/variables/ID chứng cứ; không dựng event/actor/document giả | Replay và lịch sử giữ khung khoá; ngoại lệ thật giữ nguyên |
| ContractDetailPage | pages/ContractDetailPage.tsx, lib/detail.ts | Dòng mốc và bảng ảo dùng latest; không thay trạng thái execution | Chín tab, filter, virtual table, mở/thu, EvidenceViewer/PdfTile |
| MilestoneJourney | components/MilestoneJourney.tsx | Nhận evaluation tùy chọn để hiện bước chấm; caller khác không đổi | Link/quyền/pending popover hiện có |
| Chưa có | hooks/useLatestDecision.ts, lib/decision.ts, components/DecisionReadState.tsx | Query có quyền và scope tài khoản/tổ chức, phân biệt empty/error, kiểm trace và hash | Thành phần shared được tái dùng, không sửa nền |
| Dịch đã port | locales/vi.json, locales/en.json | Cùng khóa mới; mô tả đúng VND/half-up/tỷ số | Namespace feature, chuyển vi/en |
| Test và visual tool đã có | pages/restoredWorkflow.test.tsx, tools/visual-server.mjs | Giữ test cũ, đổi số panel chưa khả dụng hợp lệ; fixture visual bật riêng | Không giảm số test, fixture không vào bundle ứng dụng |
| Chưa có | pages/decisionLive.test.tsx, lib/decision.test.ts, hooks/useLatestDecision.test.tsx, test/decision-fixture.json | MSW success/error/precision/scope và helper regression; dữ liệu nhỏ viết tay | renderWithApp + MSW, không Data Pack |
| Tài liệu | CHANGELOG.md, docs/bao-cao/restore-milestones/API_THIEU.md, báo cáo/kịch bản này | Cập nhật endpoint đã có và phần còn thiếu | Không sửa tài liệu nền |

## Chỗ chưa chốt / cần TV4 và TV5 biết

**MILESTONE_ID_VERIFIED vẫn chưa được chốt.** Web gọi bằng nguyên ID mà GET executions trả ra;
không ghép contractId/sequence hoặc đổi mã mốc. Nếu ID của hai service khác nhau, màn sẽ hiện chưa chấm.
Việc xác nhận ánh xạ thuộc TV4/TV5.

EvaluationFacts là fact tóm tắt, không phải body request gốc. Không có đủ event rows, actors,
document metadata, người chịu trách nhiệm hoặc toàn bộ status history. Không gọi identity để lấp dữ liệu.
Trace không mang evaluationId riêng: kiểm so với trace nhúng để tránh hiển thị lẫn hai lần chấm.
Ngày cuối sau gia hạn và tiền trần dạng số tiền chưa được trả riêng: giữ hàng, hiển thị thiếu dữ liệu.
Các lựa chọn này không thay đổi nghiệp vụ engine hay làm tròn lại tiền ở web.

## Bằng chứng

Kịch bản: [milestones-decision-live.md](../../kich-ban/milestones-decision-live.md),
[vi](../../kich-ban/milestones-decision-live-vi.scenario.json),
[en](../../kich-ban/milestones-decision-live-en.scenario.json).
Ảnh dùng fixture HTTP viết tay với pnpm dev; **không phải E2E backend thật**.
Docker CLI/socket không có trong phiên: chưa dựng stack, chưa POST facts qua gateway bằng token demo.
Không chạy ứng dụng cũ phụ thuộc MongoDB; dùng ảnh reference đã có từ lần phục hồi để đối chiếu khung.

Ảnh viewport do `pnpm screenshots` tạo; ảnh `trace-full` là bản chụp toàn trang bổ sung bằng CDP
sau khi mở các disclosure. Kiểm tự động cả bốn tổ hợp vi/en × 1280/390 cho thấy overflow ngang = 0,
không vào ErrorBoundary; có banner RELEASE, variables và SHA-256. Không sửa script nền.

| Ngôn ngữ / viewport | Reference cũ đã có | Quyết định API mới | Trace/metadata toàn trang |
| --- | --- | --- | --- |
| vi / 1280 | ![Cũ](../restore-milestones/anh/reference/vi/milestones-old-reference-vi-1280-19-decision.png) | ![Mới](anh/vi-1280-decision.png) | [Trace](anh/vi-1280-trace-full.png) |
| vi / 390 | ![Cũ](../restore-milestones/anh/reference/vi/milestones-old-reference-vi-390-19-decision.png) | ![Mới](anh/vi-390-decision.png) | [Trace](anh/vi-390-trace-full.png) |
| en / 1280 | ![Cũ](../restore-milestones/anh/reference/en/milestones-old-reference-en-1280-19-decision.png) | ![Mới](anh/en-1280-decision.png) | [Trace](anh/en-1280-trace-full.png) |
| en / 390 | ![Cũ](../restore-milestones/anh/reference/en/milestones-old-reference-en-390-19-decision.png) | ![Mới](anh/en-390-decision.png) | [Trace](anh/en-390-trace-full.png) |


## Số dòng và diff stat từng tệp đã phục hồi

| Tệp | Dòng cũ | Dòng mới |
| --- | ---: | ---: |
| components/DecisionBanner.tsx | 237 | 293 |
| components/DecisionTrace.tsx | 74 | 78 |
| components/DecisionEventTable.tsx | 153 | 188 |
| components/RulesPanel.tsx | 136 | 243 |
| components/AmountsPanel.tsx | 119 | 166 |
| components/ConditionsPanel.tsx | 135 | 158 |
| components/VariablesPanel.tsx | 49 | 103 |
| components/MilestoneJourney.tsx | 218 | 154 |
| pages/MilestoneDecisionPage.tsx | 151 | 228 |
| pages/ContractDetailPage.tsx | 1116 | 1443 |

Khác biệt là adapter API/DTO, Money, quyền, i18n và trạng thái thiếu dữ liệu nêu trong bảng trên.
CSS module giữ nguyên; không dùng số dòng để thay thế kiểm bố cục.

```text
.../milestones/components/DecisionBanner.tsx       | 180 ++++++++++++++-------
 1 file changed, 118 insertions(+), 62 deletions(-)
.../milestones/components/DecisionTrace.tsx        | 68 ++++++++++++----------
 1 file changed, 36 insertions(+), 32 deletions(-)
.../milestones/components/DecisionEventTable.tsx   | 39 ++++++++++++++++++++--
 1 file changed, 37 insertions(+), 2 deletions(-)
.../features/milestones/components/RulesPanel.tsx  | 141 ++++++++++++++++++---
 1 file changed, 124 insertions(+), 17 deletions(-)
.../milestones/components/AmountsPanel.tsx         | 115 +++++++++++++++------
 1 file changed, 81 insertions(+), 34 deletions(-)
.../milestones/components/ConditionsPanel.tsx      | 109 +++++++++++++--------
 1 file changed, 66 insertions(+), 43 deletions(-)
.../milestones/components/VariablesPanel.tsx       | 68 +++++++++++++++++++---
 1 file changed, 61 insertions(+), 7 deletions(-)
.../milestones/components/MilestoneJourney.tsx     | 234 ++++++++-------------
 1 file changed, 85 insertions(+), 149 deletions(-)
.../milestones/pages/MilestoneDecisionPage.tsx     | 309 +++++++++++++--------
 1 file changed, 193 insertions(+), 116 deletions(-)
.../milestones/pages/ContractDetailPage.tsx        | 833 ++++++++++++++-------
 1 file changed, 580 insertions(+), 253 deletions(-)
```


## Kết quả kiểm tra cuối

Lệnh chạy với hai CPU/two workers do giới hạn 256 PID của phiên; không sửa cấu hình hoặc hạ ngưỡng.

| Lệnh / bằng chứng | Kết quả |
| --- | --- |
| pnpm test trước thay đổi | 445/445 đạt |
| pnpm check: typecheck | Đạt |
| pnpm check: lint | Đạt |
| pnpm check: format:check | Đạt |
| pnpm check: coverage | 470/470 test, 76 tệp; statements 87,07%, branches 79,90%, functions 92,47%, lines 88,18%; ngưỡng 65% giữ nguyên |
| pnpm check: build | Đạt |
| pnpm check:budget | Đạt; không nâng ngân sách |
| pnpm check:base | Đạt; không sửa nền/CSS module |
| pnpm screenshots, vi và en | Mỗi ngôn ngữ 2 viewport, toàn bộ bước đạt |
| CDP kiểm trace/metadata mở | Bốn tổ hợp đều overflow ngang 0, không ErrorBoundary |
| E2E Docker/gateway với POST thật | Chưa xác nhận: không có Docker CLI/socket trong phiên |

Giữ đủ 445 test cũ, thêm 25 test. Ba ca cache kiểm tách tổ chức, thu hồi quyền và backend 403;
refetch thủ công cũng không được gửi request khi thiếu engine:read. Các test MSW kiểm RELEASE/HOLD/
PENALTY + legalWarning, 404 đúng/sai code, 403, 503/retry, số nguyên trên giới hạn Number an toàn,
rule version/hash, trace xen giữa lần chấm, nguyên ID execution và không POST evaluations.

CI GitHub chưa chạy vì không push/mở PR theo yêu cầu. Báo cáo này và tám PNG là bằng chứng được giữ;
log chạy lệnh, profile Chrome, ảnh trung gian và server tạm được dọn khỏi phiên.
