import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { testUser, renderWithApp } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import "../i18n";
import type { BankTransfer } from "../paymentOrders";
import { BankTransferActions } from "./BankTransferActions";

const pending: BankTransfer = {
  id: "t1",
  orderId: "o1",
  amountVnd: "394800000",
  status: "PENDING",
  reference: null,
  attempts: 1,
  history: [],
};
const finance = testUser({
  role: "FINANCE_APPROVER",
  permissions: ["payments:transfer"],
});
const open = (user = finance) =>
  renderWithApp(<BankTransferActions orderId="o1" />, { user });

describe("bank instruction workspace", () => {
  it("waits for confirmation, sends once on a double click, then reconciles a timeout", async () => {
    let transfer: typeof pending | null = null;
    let sends = 0;
    let reconciles = 0;
    server.use(
      http.get("*/api/v1/payment-orders/o1/bank-transfers", () =>
        transfer ? ok(transfer) : fail(404, "TRANSFER_NOT_FOUND"),
      ),
      http.post(
        "*/api/v1/payment-orders/o1/bank-transfers",
        async ({ request }) => {
          sends++;
          expect(await request.text()).toBe("");
          transfer = pending;
          await new Promise((resolve) => setTimeout(resolve, 80));
          return fail(504, "UPSTREAM_TIMEOUT");
        },
      ),
      http.post(
        "*/api/v1/payment-orders/o1/bank-transfers/reconcile",
        async ({ request }) => {
          reconciles++;
          expect(await request.text()).toBe("");
          transfer = { ...pending, status: "SETTLED", reference: "BANK-1" };
          return ok(transfer);
        },
      ),
    );
    open();
    await waitFor(() =>
      expect(screen.getByTestId("send-bank-transfer")).toBeEnabled(),
    );
    await userEvent.click(screen.getByTestId("send-bank-transfer"));
    expect(sends).toBe(0);
    await userEvent.dblClick(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Chuyển tiền",
      }),
    );
    expect(await screen.findByTestId("bank-error")).toHaveTextContent(
      /đối soát/,
    );
    await waitFor(() =>
      expect(screen.getByTestId("reconcile-bank-transfer")).toBeEnabled(),
    );
    expect(screen.queryByTestId("send-bank-transfer")).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId("reconcile-bank-transfer"));
    expect(await screen.findByText("Đã tất toán")).toBeInTheDocument();
    expect(screen.getByTestId("retry-payment-delivery")).toBeDisabled();
    expect(sends).toBe(1);
    expect(reconciles).toBe(1);
  });

  it("does not read or send bank data for a reader without payment permission", async () => {
    let called = 0;
    server.use(
      http.get("*/api/v1/payment-orders/o1/bank-transfers", () => {
        called++;
        return ok(pending);
      }),
    );
    open(testUser({ role: "AUDITOR", permissions: ["contracts:read"] }));
    expect(screen.queryByTestId("bank-transfer")).not.toBeInTheDocument();
    expect(called).toBe(0);
  });

  it("locks dispatch if bank state could not be read", async () => {
    server.use(
      http.get("*/api/v1/payment-orders/o1/bank-transfers", () =>
        fail(503, "UPSTREAM_UNAVAILABLE"),
      ),
    );
    open();
    expect(await screen.findByTestId("bank-error")).toHaveTextContent(
      /Tải lại/,
    );
    expect(screen.getByTestId("send-bank-transfer")).toBeDisabled();
  });

  it("retries an existing instruction through the safe retry endpoint", async () => {
    let retries = 0;
    server.use(
      http.get("*/api/v1/payment-orders/o1/bank-transfers", () => ok(pending)),
      http.post(
        "*/api/v1/payment-orders/o1/bank-transfers/retry",
        async ({ request }) => {
          retries++;
          expect(await request.text()).toBe("");
          return ok(pending);
        },
      ),
    );
    open();
    await waitFor(() =>
      expect(screen.getByTestId("retry-payment-delivery")).toBeEnabled(),
    );
    await userEvent.click(screen.getByTestId("retry-payment-delivery"));
    await waitFor(() => expect(retries).toBe(1));
  });
});
