# Nguồn dữ liệu và khả năng còn thiếu

Dùng thật: GET /executions/:contractId, GET /contracts/:id, GET /milestones/:id/evidence, GET /milestones/:id/history; POST /milestones/:id/exceptions. GET evidence/history đã có trong controller execution mặc dù OpenAPI sibling còn thiếu mục GET tương ứng. Backend không được sửa trong PR này.

Các khoản thiếu sau được giữ UI + thông báo chưa khả dụng:

- Các phần chưa đủ của read model MilestoneDetail: hồ sơ sự kiện đã phân loại, status changes, responsible people, vote preview. Evaluation đã lưu, rule outcomes, rule version/digest và variables đã được mở bằng API decision thật. Decision đã có GET /decisions/:milestoneId, /trace và GET /rule-sets. Nhánh decision-live nối các phần này; xem [báo cáo decision-live](../decision-live/README.md). Web vẫn không gửi POST để giả thành màn đọc.
- Replay/timeline evaluations, verification bundle của engine. Không có GET tương ứng để kiểm lại lịch sử/decision bundle.
- ApprovalView/vote preview, payment instruction và retry delivery. Payment có GET/POST /payment-orders nhưng response không thay thế được ApprovalView/PaymentInstruction cũ; POST approvals/rejections trong workspace hiện tại giữ nguyên.
- API proposal/decision/withdrawal/list cho amendments, liquidation, acceptance requests; contract notices/canPropose flags.
- Tệp gốc/PDF preview hợp đồng, evidence download theo event; các /contract-files, /evidence-documents là URL cũ nên đều bị capability chặn. Execution binding chỉ có hash/thời điểm, không có documentId/PDF URL để tự dựng link tải.
- Lịch sử từng lượt ký + chức danh/email/người chịu trách nhiệm. Tên tổ chức lấy execution; memberId chỉ hiển thị như mã và nhãn thiếu tên.

Không gọi service identity để đoán tên. Không lấy mã tổ chức làm tên bên, không ruleSet default, không dựng metadata ký/decision/tiền.

Với execution legacy/demo không có hợp đồng soạn tương ứng, GET /contracts/:id có thể 404; lỗi đó không làm mất execution. Điều khoản không biết giữ trạng thái thiếu dữ liệu. Hợp đồng mới có signed binding dùng dữ liệu bộ luật đã đóng băng, ưu tiên hơn terms.

Route /contracts/:id của màn soạn/rà soát vẫn do contracts feature sở hữu. Chi tiết thực hiện giữ /execution/contracts/:contractId. Không đổi behavior contracts/digitize/audit/quản trị quyền.
