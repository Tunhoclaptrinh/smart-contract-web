import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithApp } from "@/test/render";
import { fail, http, server } from "@/test/server";
import { EvidenceRows } from "../pages/PaymentApprovalPage";
import {
  EvidenceViewerButton,
  InvoiceCard,
  type EvidenceEvent,
} from "./EvidenceDrawer";

const invoiceEvent: EvidenceEvent = {
  id: "EV1",
  type: "INVOICE",
  at: "2026-10-12T03:00:00.000Z",
  recordedBy: "Vũ Thanh Hà",
  origin: "APP",
  documentId: "DOC1",
  fileName: "hoa-don.pdf",
  invoice: {
    symbol: "C26TAA",
    number: "0001234",
    issueDate: "2026-10-11",
    sellerTaxCode: "0312345678",
    amountVnd: "10000000",
  },
  document: null,
};
const acceptanceEvent: EvidenceEvent = {
  id: "EV2",
  type: "ACCEPTANCE",
  at: "2026-10-12T04:00:00.000Z",
  actor: "BUYER",
  origin: "SEED",
  documentId: "DOC2",
  fileName: null,
  invoice: null,
  document: null,
};
const withDocument = (stored: boolean, signatureValid: boolean) =>
  ({
    ...invoiceEvent,
    invoice: null,
    document: {
      fileName: "bien-ban.pdf",
      stored,
      signatureValid,
      signedBy: "Vũ Thanh Hà",
      signedAt: "2026-10-12T03:00:00.000Z",
      sha256: "b".repeat(64),
    },
  }) satisfies EvidenceEvent;

const rows = (events: EvidenceEvent[], plannedVnd = "10000000") =>
  renderWithApp(
    <ul>
      <EvidenceRows events={events} plannedVnd={plannedVnd} />
    </ul>,
  );

describe("evidence rows", () => {
  it("lists every event, with the invoice amount in whole VND", () => {
    rows([invoiceEvent, acceptanceEvent]);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText(/C26TAA · 0001234/)).toBeInTheDocument();
    expect(screen.getByLabelText(/10\.000\.000/)).toBeInTheDocument();
    expect(screen.getAllByTestId("evidence-view")).toHaveLength(2);
  });

  it("draws nothing for an empty list", () => {
    rows([]);
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.queryByTestId("evidence-view")).not.toBeInTheDocument();
  });
});

describe("evidence viewer", () => {
  it("shows the invoice next to the milestone value and says it matches", async () => {
    renderWithApp(
      <EvidenceViewerButton event={invoiceEvent} plannedVnd="10000000" />,
    );
    await userEvent.click(screen.getByTestId("evidence-view"));
    const card = await screen.findByTestId("invoice-card");
    expect(within(card).getByLabelText(/10\.000\.000/)).toBeInTheDocument();
    expect(card).toHaveTextContent(/Khớp giá trị mốc/);
    expect(card).not.toHaveTextContent(/Lệch/);
  });

  it("says when the invoice differs from the milestone value", () => {
    renderWithApp(
      <InvoiceCard invoice={invoiceEvent.invoice!} plannedVnd="9000000" />,
    );
    const card = screen.getByTestId("invoice-card");
    expect(card).toHaveTextContent(/Lệch giá trị mốc/);
    // The comparison is exact on big numbers too (no float).
    renderWithApp(
      <InvoiceCard
        invoice={{ ...invoiceEvent.invoice!, amountVnd: "9007199254740993" }}
        plannedVnd="9007199254740992"
      />,
    );
    expect(screen.getAllByTestId("invoice-card")[1]).toHaveTextContent(/Lệch/);
  });

  it("copes with an event that has neither invoice nor file: it says so and shows the ids", async () => {
    renderWithApp(
      <EvidenceViewerButton event={acceptanceEvent} plannedVnd="10000000" />,
    );
    await userEvent.click(screen.getByTestId("evidence-view"));
    expect(
      await screen.findByText(/Chứng từ của hợp đồng demo dựng sẵn/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Chỉ có mã tài liệu \(DOC2\)/)).toBeInTheDocument();
    expect(screen.queryByTestId("invoice-card")).not.toBeInTheDocument();
  });

  it("warns that a stored file with a broken signature cannot be relied on", async () => {
    server.use(
      http.get("*/api/v1/evidence-documents/*/download", () =>
        fail(404, "RECORD_NOT_FOUND"),
      ),
    );
    renderWithApp(
      <EvidenceViewerButton
        event={withDocument(true, false)}
        plannedVnd="10000000"
      />,
    );
    await userEvent.click(screen.getByTestId("evidence-view"));
    expect(
      await screen.findByText(/không dựa vào chứng từ này/),
    ).toBeInTheDocument();
  });

  it("shows a translated warning, not a crash, when the document cannot be opened", async () => {
    server.use(
      http.get("*/api/v1/evidence-documents/*/download", () =>
        fail(500, "INTERNAL_ERROR"),
      ),
    );
    renderWithApp(
      <EvidenceViewerButton
        event={withDocument(true, true)}
        plannedVnd="10000000"
      />,
    );
    await userEvent.click(screen.getByTestId("evidence-view"));
    expect(await screen.findByText(/Tệp còn nguyên vẹn/)).toBeInTheDocument();
    expect(
      await screen.findByText(/Không kết xuất được tài liệu/),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("INTERNAL_ERROR");
  });

  it("does not ask for the file when the API says it is not stored", async () => {
    let asked = 0;
    server.use(
      http.get("*/api/v1/evidence-documents/*/download", () => {
        asked += 1;
        return fail(404, "RECORD_NOT_FOUND");
      }),
    );
    renderWithApp(
      <EvidenceViewerButton
        event={withDocument(false, true)}
        plannedVnd="10000000"
      />,
    );
    await userEvent.click(screen.getByTestId("evidence-view"));
    expect(
      await screen.findByText(/không dựa vào chứng từ này/),
    ).toBeInTheDocument();
    expect(asked).toBe(0);
  });
});
