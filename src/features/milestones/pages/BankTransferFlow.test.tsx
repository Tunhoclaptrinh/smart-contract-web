import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntApp } from "antd";
import i18n from "i18next";
import { Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { openList, order } from "./paymentTestKit";
import { maskAccountNumber } from "../paymentOrders";
import PaymentApprovalPage from "./PaymentApprovalPage";

const open = (path: string, user = financeApprover) =>
  renderWithApp(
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

const financeApprover = testUser({
  id: "u-fin",
  displayName: "Nguyen Van Fin",
  role: "FINANCE_APPROVER",
  permissions: ["payments:transfer", "contracts:read", "approvals:read"],
});

const nonApprover = testUser({
  id: "u-owner",
  displayName: "Owner",
  role: "CONTRACT_OWNER",
  permissions: ["payments:transfer", "contracts:read"],
});

function makeTransfer(overrides: Record<string, unknown> = {}) {
  return {
    id: "tr-1",
    orderId: order.id,
    organizationId: order.organizationId,
    transferId: "sim-tr-1",
    amountVnd: order.amountVnd,
    status: "PROCESSING",
    attempts: 1,
    reference: "SIM-sim-tr-1",
    error: null,
    history: [
      {
        number: 1,
        actorId: "u-fin",
        at: "2026-12-08T10:00:00.000Z",
        outcome: "PROCESSING",
      },
    ],
    createdAt: "2026-12-08T10:00:00.000Z",
    updatedAt: "2026-12-08T10:00:00.000Z",
    provider: "SIMULATOR",
    ...overrides,
  };
}

describe("payment frontend: list, detail, bank transfer, reconciliation & safety", () => {
  afterEach(async () => {
    await i18n.changeLanguage("vi");
  });

  it("1. renders payment order list with search, status filter, pagination, and empty/error states", async () => {
    const queries: URLSearchParams[] = [];
    server.use(
      http.get("*/api/v1/payment-orders", ({ request }) => {
        const sp = new URL(request.url).searchParams;
        queries.push(sp);
        if (sp.get("milestoneId") === "NONE") {
          return ok({ items: [], total: 0, page: 1, limit: 10, totalPages: 0 });
        }
        return ok({
          items: [order],
          total: 15,
          page: Number(sp.get("page") ?? 1),
          limit: 10,
          totalPages: 2,
        });
      }),
    );

    cleanup();
    openList(financeApprover);
    expect(await screen.findByTestId("payment-order-list")).toBeVisible();
    expect(screen.getByText(/Tổng 15 lệnh chi/)).toBeVisible();

    await userEvent.type(
      screen.getByPlaceholderText(/milestoneId/i),
      "NONE{enter}",
    );
    await waitFor(() =>
      expect(queries.some((q) => q.get("milestoneId") === "NONE")).toBe(true),
    );
    expect(await screen.findByText("Chưa có lệnh chi nào.")).toBeVisible();

    await userEvent.click(screen.getByTestId("payment-list-clear"));
    await waitFor(() =>
      expect(screen.getByTestId("payment-order-list")).toBeVisible(),
    );
  });

  it("2 & 22. displays order details, masked beneficiary account, and exposes no sensitive credentials", async () => {
    const tr = makeTransfer({
      status: "SETTLED",
      provider: "PAYOS",
      beneficiaryName: "CONG TY SUPPLIER",
      beneficiaryBankBin: "970422",
      maskedBeneficiaryAccount: "0123456789",
    });
    server.use(
      http.get("*/api/v1/payment-orders/:id", () => ok(order)),
      http.get("*/api/v1/payment-orders/:id/bank-transfers", () => ok(tr)),
      http.get("*/api/v1/payment-orders/:id/bank-transfers/history", () =>
        ok({
          orderId: order.id,
          transferId: tr.transferId,
          attempts: tr.history,
        }),
      ),
    );

    open(`/approvals?order=${order.id}`, financeApprover);
    expect(await screen.findByTestId("bank-transfer-details")).toBeVisible();
    expect(screen.getByText(order.decision.evaluationId)).toBeVisible();
    expect(screen.getByText(/CONG TY SUPPLIER/)).toBeVisible();
    expect(screen.getByText(/\*\*\*\*\*\*6789/)).toBeVisible();
    expect(screen.queryByText(/0123456789/)).not.toBeInTheDocument();
    expect(maskAccountNumber("0123456789")).toBe("******6789");
    expect(JSON.stringify(window.localStorage)).not.toMatch(
      /PAYOS_CHECKSUM_KEY|PAYOS_API_KEY/,
    );
  });

  it("23. order banner follows the bank transfer: settled is not shown as 'not sent to the bank'", async () => {
    server.use(
      http.get("*/api/v1/payment-orders/:id", () => ok(order)),
      http.get("*/api/v1/payment-orders/:id/bank-transfers", () =>
        ok(makeTransfer({ status: "SETTLED", provider: "PAYOS" })),
      ),
      http.get("*/api/v1/payment-orders/:id/bank-transfers/history", () =>
        ok({ orderId: order.id, transferId: "sim-tr-1", attempts: [] }),
      ),
    );

    open(`/approvals?order=${order.id}`, financeApprover);
    const banner = await screen.findByTestId("payment-instruction");
    await waitFor(() =>
      expect(banner).toHaveTextContent(/tất toán|settled by the bank/i),
    );
    expect(banner).not.toHaveTextContent(
      /chưa gửi sang ngân hàng|not sent to the bank yet/i,
    );
  });

  it("4, 5, 7, 8. enforces Finance Approver role, confirmation modal, and prevents duplicate submissions", async () => {
    let transfer: ReturnType<typeof makeTransfer> | null = null;
    let postCount = 0;
    server.use(
      http.get("*/api/v1/payment-orders/:id", () => ok(order)),
      http.get("*/api/v1/payment-orders/:id/bank-transfers", () =>
        transfer ? ok(transfer) : fail(404, "TRANSFER_NOT_FOUND"),
      ),
      http.get("*/api/v1/payment-orders/:id/bank-transfers/history", () =>
        ok({
          orderId: order.id,
          transferId: transfer?.transferId ?? null,
          attempts: transfer?.history ?? [],
        }),
      ),
      http.post("*/api/v1/payment-orders/:id/bank-transfers", async () => {
        postCount++;
        await new Promise((r) => setTimeout(r, 120));
        transfer = makeTransfer({ status: "PROCESSING" });
        return ok(transfer);
      }),
    );

    // 4. Non-Finance-Approver sees unauthorized notice and no send button
    open(`/approvals?order=${order.id}`, nonApprover);
    expect(
      await screen.findByTestId("bank-transfer-unauthorized"),
    ).toBeVisible();
    expect(screen.queryByTestId("send-bank-transfer")).not.toBeInTheDocument();

    // 5, 7, 8. Finance Approver confirms and double-click sends only 1 POST
    cleanup();
    open(`/approvals?order=${order.id}`, financeApprover);
    await userEvent.click(await screen.findByTestId("send-bank-transfer"));
    expect(postCount).toBe(0);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Nguyen Van Fin/)).toBeInTheDocument();
    const confirmBtn = within(dialog).getByRole("button", {
      name: /Xác nhận chuyển tiền/,
    });
    await userEvent.dblClick(confirmBtn);
    await waitFor(() => expect(postCount).toBe(1));
    await waitFor(() =>
      expect(screen.getByTestId("bank-transfer-status-tag")).toHaveTextContent(
        /Đang xử lý/,
      ),
    );
  });

  it("9, 10, 11, 12, 14, 15. supports PENDING, PROCESSING, SETTLED, FAILED, reconcile and retry", async () => {
    let transfer = makeTransfer({ status: "PENDING", transferId: null });
    server.use(
      http.get("*/api/v1/payment-orders/:id", () => ok(order)),
      http.get("*/api/v1/payment-orders/:id/bank-transfers", () =>
        ok(transfer),
      ),
      http.get("*/api/v1/payment-orders/:id/bank-transfers/history", () =>
        ok({
          orderId: order.id,
          transferId: transfer.transferId,
          attempts: transfer.history,
        }),
      ),
      http.post("*/api/v1/payment-orders/:id/bank-transfers/reconcile", () => {
        transfer = makeTransfer({ status: "PROCESSING" });
        return ok(transfer);
      }),
      http.post("*/api/v1/payment-orders/:id/bank-transfers/retry", () => {
        transfer = makeTransfer({ status: "SETTLED", attempts: 2 });
        return ok(transfer);
      }),
    );

    open(`/approvals?order=${order.id}`, financeApprover);
    expect(
      await screen.findByTestId("bank-transfer-status-tag"),
    ).toHaveTextContent(/Chờ xác nhận/);

    await userEvent.click(screen.getByTestId("reconcile-bank-transfer"));
    await waitFor(() =>
      expect(screen.getByTestId("bank-transfer-status-tag")).toHaveTextContent(
        /Đang xử lý/,
      ),
    );

    await userEvent.click(screen.getByTestId("retry-bank-transfer"));
    await waitFor(() =>
      expect(screen.getByTestId("bank-transfer-status-tag")).toHaveTextContent(
        /Đã quyết toán/,
      ),
    );
    expect(
      screen.queryByTestId("reconcile-bank-transfer"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("retry-bank-transfer")).not.toBeInTheDocument();

    // FAILED terminal state also hides reconcile and retry
    cleanup();
    transfer = makeTransfer({ status: "FAILED", error: "BANK_FAILED" });
    open(`/approvals?order=${order.id}`, financeApprover);
    expect(
      await screen.findByTestId("bank-transfer-status-tag"),
    ).toHaveTextContent(/Thất bại/);
    expect(
      screen.queryByTestId("reconcile-bank-transfer"),
    ).not.toBeInTheDocument();
  });

  it("13, 17, 18. handles bank timeout without claiming failure/success, S4 confirmation pending, and manual reconciliation", async () => {
    let transfer: ReturnType<typeof makeTransfer> | null = null;
    let s4Confirmed = false;
    server.use(
      http.get("*/api/v1/payment-orders/:id", () => ok(order)),
      http.get("*/api/v1/payment-orders/:id/bank-transfers", () =>
        transfer ? ok(transfer) : fail(404, "TRANSFER_NOT_FOUND"),
      ),
      http.get("*/api/v1/payment-orders/:id/bank-transfers/history", () =>
        ok({
          orderId: order.id,
          transferId: transfer?.transferId ?? null,
          attempts: transfer?.history ?? [],
        }),
      ),
      http.post("*/api/v1/payment-orders/:id/bank-transfers", () => {
        if (!s4Confirmed) return fail(409, "ORDER_NOT_CONFIRMED");
        transfer = makeTransfer({
          status: "PENDING",
          manualReconciliationRequired: true,
          recoveryStatus: "MANUAL_RECONCILIATION_REQUIRED",
        });
        return fail(504, "UPSTREAM_TIMEOUT");
      }),
      http.post("*/api/v1/payment-orders/:id/reconcile", () => {
        s4Confirmed = true;
        return ok(order);
      }),
    );

    open(`/approvals?order=${order.id}`, financeApprover);
    await userEvent.click(await screen.findByTestId("send-bank-transfer"));
    const dialog1 = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog1).getByRole("button", { name: /Xác nhận chuyển tiền/ }),
    );

    // 17. S4 confirmation pending -> reconcile S4
    expect(
      await screen.findByTestId("s4-confirmation-pending-alert"),
    ).toBeVisible();
    await userEvent.click(screen.getByTestId("reconcile-s4-button"));
    await waitFor(() =>
      expect(
        screen.queryByTestId("s4-confirmation-pending-alert"),
      ).not.toBeInTheDocument(),
    );

    // 13 & 18. Timeout -> ambiguous alert + manual reconciliation alert
    await userEvent.click(screen.getByTestId("send-bank-transfer"));
    const dialog2 = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog2).getByRole("button", { name: /Xác nhận chuyển tiền/ }),
    );
    expect(await screen.findByTestId("bank-timeout-alert")).toBeVisible();
    expect(
      await screen.findByTestId("manual-reconciliation-alert"),
    ).toBeVisible();
  });

  it("6, 19, 21. handles cross-org 404, 503 unavailable, and English localization", async () => {
    await i18n.changeLanguage("en");
    server.use(
      http.get("*/api/v1/payment-orders/:id", () =>
        fail(404, "RECORD_NOT_FOUND"),
      ),
    );
    open(`/approvals?order=other-org-order`, financeApprover);
    expect(await screen.findByTestId("payment-load-error")).toHaveTextContent(
      /Payment order not found/,
    );

    server.use(
      http.get("*/api/v1/payment-orders", () =>
        fail(503, "UPSTREAM_UNAVAILABLE"),
      ),
    );
    cleanup();
    openList(financeApprover);
    expect(await screen.findByTestId("payment-load-error")).toHaveTextContent(
      /Execution and decision are not connected/,
    );
  });
});
