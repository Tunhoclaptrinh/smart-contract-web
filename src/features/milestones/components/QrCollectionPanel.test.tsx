import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App as AntApp } from "antd";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { order } from "../pages/paymentTestKit";
import { BankTransferPanel } from "./BankTransferPanel";
import { QrCollectionPanel } from "./QrCollectionPanel";

const finance = testUser({
  id: "u-fin",
  role: "FINANCE_APPROVER",
  permissions: ["payments:transfer"],
});
const viewer = testUser({
  id: "u-owner",
  role: "CONTRACT_OWNER",
  permissions: ["payments:transfer"],
});

const view = (over: Record<string, unknown> = {}) => ({
  id: "tr-1",
  orderId: order.id,
  organizationId: order.organizationId,
  provider: "PAYOS_QR",
  amountVnd: order.amountVnd,
  status: "PROCESSING",
  attempts: 1,
  reference: null,
  error: null,
  history: [],
  orderCode: 1796000000123,
  paymentLinkId: "pl-1",
  checkoutUrl: "https://pay.example.test/web/pl-1",
  qrCode: "000201-test-qr",
  collectionStatus: "PENDING",
  supplierPaid: false,
  notice: "QR_COLLECTION_ONLY_NOT_SUPPLIER_PAYOUT",
  ...over,
});

const mount = (element: React.ReactElement, user = finance) =>
  renderWithApp(<AntApp>{element}</AntApp>, { path: "/", user });
const qrUrl = `*/api/v1/payment-orders/${order.id}/qr-collection`;

describe("payOS QR collection panel", () => {
  it("creates a QR, shows it with the collection-only notice and no supplier-paid claim", async () => {
    let created = false;
    server.use(
      http.get(qrUrl, () =>
        created ? ok(view()) : fail(404, "TRANSFER_NOT_FOUND"),
      ),
      http.post(qrUrl, () => {
        created = true;
        return ok(view());
      }),
      http.post(`${qrUrl}/reconcile`, () => ok(view())),
    );
    mount(<QrCollectionPanel order={order} />);
    expect(await screen.findByTestId("qr-collection-notice")).toHaveTextContent(
      /KHÔNG phải chi trả cho nhà cung cấp/,
    );
    await userEvent.click(await screen.findByTestId("qr-create"));
    expect(await screen.findByTestId("qr-code")).toBeInTheDocument();
    expect(screen.getByText(/Chưa thực hiện/)).toBeInTheDocument();
    expect(screen.queryByText(/tất toán/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("qr-cancel")).toBeInTheDocument();
  });

  it("a collected QR says money reached the channel, not the supplier, and offers no more actions", async () => {
    server.use(
      http.get(qrUrl, () =>
        ok(
          view({
            status: "COLLECTED",
            collectionStatus: "PAID",
            paidAmountVnd: order.amountVnd,
            paidAt: "2026-12-10T10:00:00.000Z",
          }),
        ),
      ),
    );
    mount(<QrCollectionPanel order={order} />);
    expect(await screen.findByTestId("qr-collected")).toHaveTextContent(
      /vẫn chờ chi trả thật cho nhà cung cấp/,
    );
    expect(screen.queryByTestId("qr-code")).not.toBeInTheDocument();
    expect(screen.queryByTestId("qr-create")).not.toBeInTheDocument();
    expect(screen.queryByTestId("qr-cancel")).not.toBeInTheDocument();
    expect(screen.queryByText(/tất toán/i)).not.toBeInTheDocument();
  });

  it("an expired QR can be replaced, a manual-reconciliation one cannot", async () => {
    server.use(
      http.get(qrUrl, () =>
        ok(
          view({ status: "FAILED", collectionStatus: "EXPIRED", qrCode: null }),
        ),
      ),
    );
    mount(<QrCollectionPanel order={order} />);
    await waitFor(() =>
      expect(screen.getByTestId("qr-create")).toHaveTextContent(/mới/),
    );
    expect(screen.getByText(/Mã QR đã đóng/)).toBeInTheDocument();
  });

  it("an intent with no QR yet (payOS never answered) offers a safe retry", async () => {
    server.use(
      http.get(qrUrl, () =>
        ok(
          view({
            status: "PENDING",
            collectionStatus: "PENDING",
            qrCode: null,
            paymentLinkId: null,
          }),
        ),
      ),
    );
    mount(<QrCollectionPanel order={order} />);
    expect(await screen.findByTestId("qr-create")).toBeInTheDocument();
    expect(screen.queryByTestId("qr-code")).not.toBeInTheDocument();
  });

  it("a user who is not the finance approver cannot create or cancel", async () => {
    server.use(http.get(qrUrl, () => fail(404, "TRANSFER_NOT_FOUND")));
    mount(<QrCollectionPanel order={order} />, viewer);
    await waitFor(() =>
      expect(
        screen.getByText(/Chỉ người phê duyệt tài chính/),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByTestId("qr-create")).not.toBeInTheDocument();
  });

  it("the settlement panel follows the deployment mode and offers no payout in QR mode", async () => {
    server.use(
      http.get(`${qrUrl}/mode`, () =>
        ok({ mode: "QR", supplierPayout: false }),
      ),
      http.get(qrUrl, () => fail(404, "TRANSFER_NOT_FOUND")),
    );
    mount(<BankTransferPanel order={order} />);
    expect(await screen.findByTestId("qr-create")).toBeInTheDocument();
    expect(screen.queryByTestId("send-bank-transfer")).not.toBeInTheDocument();
  });

  it("with QR beside the simulator, an order with no instruction offers both; the first choice hides the other", async () => {
    const both = {
      mode: "SIMULATOR",
      qr: true,
      simulator: true,
      supplierPayout: false,
    };
    server.use(
      http.get(`${qrUrl}/mode`, () => ok(both)),
      http.get(qrUrl, () => fail(404, "TRANSFER_NOT_FOUND")),
      http.get(`*/api/v1/payment-orders/${order.id}/bank-transfers`, () =>
        fail(404, "TRANSFER_NOT_FOUND"),
      ),
    );
    const first = mount(<BankTransferPanel order={order} />);
    // Default channel is the simulator; the payer switches to the real QR in the UI.
    expect(await screen.findByTestId("send-bank-transfer")).toBeInTheDocument();
    expect(screen.queryByTestId("qr-create")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("QR thật (payOS)"));
    expect(await screen.findByTestId("qr-create")).toBeInTheDocument();
    expect(screen.queryByTestId("send-bank-transfer")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("Simulator"));
    expect(await screen.findByTestId("send-bank-transfer")).toBeInTheDocument();
    first.unmount();
    server.use(
      http.get(`*/api/v1/payment-orders/${order.id}/bank-transfers`, () =>
        ok(view()),
      ),
      http.get(qrUrl, () => ok(view())),
    );
    mount(<BankTransferPanel order={order} />);
    expect(await screen.findByTestId("qr-code")).toBeInTheDocument();
    expect(screen.queryByTestId("send-bank-transfer")).not.toBeInTheDocument();
    server.use(
      http.get(`*/api/v1/payment-orders/${order.id}/bank-transfers`, () =>
        ok(view({ provider: "SIMULATOR", status: "PROCESSING" })),
      ),
    );
  });
});
