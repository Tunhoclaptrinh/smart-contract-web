import { Route, Routes } from "react-router-dom";
import { App as AntApp } from "antd";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { PaymentOrder } from "../paymentOrders";
import PaymentApprovalPage from "./PaymentApprovalPage";

export const finance = testUser({
  id: "u-finance",
  role: "FINANCE_APPROVER",
  permissions: ["payments:transfer", "contracts:read"],
});
export const contract = {
  id: "CT0103",
  code: "CT0103",
  title: "Thiết bị mạng",
  valueVnd: "10000000",
  buyer: { id: "B010", name: "Nova An" },
  supplier: { name: "Phú Minh" },
};
export const milestone = {
  id: "MS0412",
  contractId: "CT0103",
  sequence: 2,
  name: "Giao phần cứng",
  status: "WAITING_APPROVAL",
  dueDate: "2026-10-12",
  plannedVnd: "10000000",
  pending: [
    {
      key: "APPROVAL:FINANCE_APPROVER",
      kind: "APPROVAL",
      state: "BLOCKING",
      side: "BUYER",
      subject: "FINANCE_APPROVER",
    },
  ],
};
export const order: PaymentOrder = {
  id: "9f3c1d8e-0000-4000-8000-000000000001",
  version: 1,
  createdAt: "2026-10-13T03:00:00.000Z",
  updatedAt: "2026-10-13T03:00:00.000Z",
  organizationId: "B010",
  createdBy: "u-finance",
  members: [{ userId: "u-finance" }],
  contractId: "CT0103",
  milestoneId: "MS0412",
  amountVnd: "9500000",
  decision: {
    evaluationId: "ev-1",
    decision: "PENALTY",
    decisionSha256: "a".repeat(64),
  },
  status: "APPROVED",
};
export const page = (...items: PaymentOrder[]) => ({
  items,
  total: items.length,
  page: 1,
  limit: 20,
  totalPages: 1,
});

/** What the milestone screen reads besides payment, answered as execution's contract describes. */
export function execution(pending = milestone.pending) {
  server.use(
    http.get("*/api/v1/executions/CT0103", () =>
      ok({ contract, milestones: [{ ...milestone, pending }] }),
    ),
    http.get("*/api/v1/milestones/MS0412/evidence", () => ok([])),
    http.get("*/api/v1/contract-files/*/view", () =>
      fail(404, "RECORD_NOT_FOUND"),
    ),
  );
}

/** Execution cannot be reached: the milestone id is unknown. */
export function executionDown() {
  server.use(
    http.get("*/api/v1/executions/CT0103", () => fail(404, "RECORD_NOT_FOUND")),
    http.get("*/api/v1/contract-files/*/view", () =>
      fail(404, "RECORD_NOT_FOUND"),
    ),
  );
}

export const open = (path: string, user = finance) => {
  server.use(
    http.get("*/api/v1/payment-orders/:id/bank-transfers", () =>
      fail(404, "TRANSFER_NOT_FOUND"),
    ),
  );
  return renderWithApp(
    <AntApp>
      <Routes>
        <Route
          path="/approvals/:contractId?/:milestoneNo?"
          element={<PaymentApprovalPage />}
        />
      </Routes>
    </AntApp>,
    { path, user },
  );
};
export const openMilestone = (user = finance) =>
  open("/approvals/CT0103/2", user);
export const openList = (user = finance) => open("/approvals", user);
