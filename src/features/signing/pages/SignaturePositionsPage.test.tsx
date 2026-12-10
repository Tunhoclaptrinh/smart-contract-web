import { describe, expect, it } from "vitest";
import "../test/mock-pdf";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import SignaturePositionsPage from "./SignaturePositionsPage";

const PERMS = ["contracts:signature-slots", "documents:upload", "signing:sign"];
const owner = testUser({ id: "u-owner", permissions: PERMS });

function mockSetupHandlers(options?: {
  frozen?: boolean;
  documentId?: string;
  withExistingPositions?: boolean;
  saveErrorCode?: string;
}) {
  let putBody: unknown = null;
  let docGenerated = Boolean(options?.documentId);

  server.use(
    http.post("*/api/v1/signing-sessions", () => ok({ id: "sess-1" })),
    http.get("*/api/v1/signing-sessions/:id", () =>
      options?.frozen
        ? ok({
            id: "sess-1",
            contractId: "c-1",
            organizationId: "B010",
            documentId: "doc-1",
            documentSha256: "a".repeat(64),
            digitalSignatureRequired: true,
            status: "IN_PROGRESS",
            steps: [
              {
                stepNo: 1,
                signerUserId: "u-owner",
                signerName: "Nguyễn Văn An",
                party: "BUYER",
                organizationId: "B010",
                status: "CURRENT",
                method: null,
                signedAt: null,
                proof: null,
              },
              {
                stepNo: 2,
                signerUserId: "u-supplier",
                signerName: "Trần Minh",
                party: "SUPPLIER",
                organizationId: "S015",
                status: "WAITING",
                method: null,
                signedAt: null,
                proof: null,
              },
            ],
          })
        : fail(404, "SIGNING_NOT_FOUND"),
    ),
    http.get("*/api/v1/contracts/:id", () =>
      ok({
        id: "c-1",
        code: "HD-2026-001",
        title: "Cung cấp thiết bị mạng",
        state: options?.frozen ? "SIGNING" : "AGREED",
        type: "GOODS_SUPPLY",
        organizationId: "B010",
        supplierId: "S015",
        buyerName: "Công ty Nova An",
        supplierName: "Công ty Phú Minh",
        valueVnd: "1000000000",
        startDate: "2026-12-01",
        endDate: "2027-06-30",
        version: 2,
        updatedAt: "2026-12-01T10:00:00Z",
        ruleSetId: "R_GOODS_STD",
        ruleSetVersion: "1.0.0",
      }),
    ),
    http.get("*/api/v1/signing-sessions/contracts/:contractId/setup", () =>
      ok({
        title: "Cung cấp thiết bị mạng",
        status: "AGREED",
        documentId: options?.documentId,
        signers: [
          {
            stepNo: 1,
            signerUserId: "u-owner",
            signerName: "Nguyễn Văn An",
            party: "BUYER",
            organizationId: "B010",
          },
          {
            stepNo: 2,
            signerUserId: "u-supplier",
            signerName: "Trần Minh",
            party: "SUPPLIER",
            organizationId: "S015",
          },
        ],
      }),
    ),
    http.get("*/api/v1/documents/:docId", () =>
      ok({
        id: options?.documentId ?? "doc-1",
        name: "HD-2026-001.pdf",
        contractId: "c-1",
        organizationId: "B010",
        sha256: "b".repeat(64),
        purpose: "PRIMARY",
        size: 12345,
        mediaType: "application/pdf",
        kind: "PDF",
        frozen: Boolean(options?.frozen),
        sealed: false,
        sealedAt: null,
        signaturePositions: options?.withExistingPositions
          ? [
              {
                signerUserId: "u-owner",
                page: 2,
                x: 0.08,
                y: 0.6,
                width: 0.36,
                height: 0.12,
              },
            ]
          : [],
      }),
    ),
    http.post(
      "*/api/v1/signing-sessions/contracts/:contractId/document",
      () => {
        docGenerated = true;
        return ok({
          id: "doc-gen",
          name: "HD-2026-001.pdf",
          contractId: "c-1",
          organizationId: "B010",
          sha256: "c".repeat(64),
          purpose: "PRIMARY",
          size: 1024,
          mediaType: "application/pdf",
          kind: "PDF",
          frozen: false,
          sealed: false,
          sealedAt: null,
        });
      },
    ),
    http.put(
      "*/api/v1/documents/:docId/signature-positions",
      async ({ request }) => {
        if (options?.saveErrorCode) {
          return fail(409, options.saveErrorCode);
        }
        putBody = await request.json();
        return ok({
          id: "doc-gen",
          name: "HD-2026-001.pdf",
          contractId: "c-1",
          organizationId: "B010",
          sha256: "c".repeat(64),
          purpose: "PRIMARY",
          size: 1024,
          mediaType: "application/pdf",
          kind: "PDF",
          frozen: false,
          sealed: false,
          sealedAt: null,
        });
      },
    ),
  );

  return {
    getPutBody: () => putBody,
    wasDocGenerated: () => docGenerated,
  };
}

function renderPositions(user = owner) {
  return renderWithApp(
    <Routes>
      <Route
        path="/contracts/:contractId/sign-positions"
        element={<SignaturePositionsPage />}
      />
      <Route
        path="/contracts/:contractId/signing"
        element={<p>Signing sequence route</p>}
      />
    </Routes>,
    { user, path: "/contracts/c-1/sign-positions" },
  );
}

describe("SignaturePositionsPage", () => {
  it("uses the signed-in account name without changing the signer ID", async () => {
    mockSetupHandlers();
    server.use(
      http.get("*/api/v1/signing-sessions/contracts/:contractId/setup", () =>
        ok({
          status: "AGREED",
          signers: [
            {
              stepNo: 1,
              signerUserId: "u-owner",
              signerName: "u-owner",
              party: "BUYER",
              organizationId: "B010",
            },
          ],
        }),
      ),
    );
    renderPositions();
    await screen.findByTestId("positions-save");
    expect(screen.getAllByText(/Nguyễn Văn An/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/u-owner/)).not.toBeInTheDocument();
  });
  it("renders permission guard when user lacks contracts:signature-slots", () => {
    renderPositions(testUser({ permissions: ["contracts:read"] }));
    expect(screen.queryByTestId("signature-canvas")).toBeNull();
  });

  it("populates default positions, opens SignedPreviewModal, generates PDF if absent, and saves normalized positions", async () => {
    const tracker = mockSetupHandlers();
    const user = userEvent.setup();
    renderPositions();

    const suggest = await screen.findByTestId("positions-suggest");
    await user.click(suggest);

    const saveBtn = await screen.findByTestId("positions-save");
    await waitFor(() => expect(saveBtn).not.toBeDisabled());
    await user.click(saveBtn);

    expect(await screen.findByTestId("signed-preview")).toBeTruthy();
    await user.click(screen.getByTestId("positions-preview-confirm"));

    expect(await screen.findByText("Signing sequence route")).toBeTruthy();
    expect(tracker.wasDocGenerated()).toBe(true);
    const saved = tracker.getPutBody() as {
      positions: Array<{
        signerUserId: string;
        page: number;
        x: number;
        y: number;
      }>;
    };
    expect(saved.positions).toHaveLength(2);
    expect(saved.positions[0].x).toBeGreaterThan(0);
    expect(saved.positions[0].x).toBeLessThanOrEqual(1);
  });

  it("blocks saving and shows frozen notice when document is already frozen in signing session", async () => {
    mockSetupHandlers({
      frozen: true,
      documentId: "doc-1",
      withExistingPositions: true,
    });
    renderPositions();

    expect(await screen.findByText(/Tài liệu đã được khoá để ký/)).toBeTruthy();
    expect(screen.getByTestId("positions-save")).toBeDisabled();
  });

  it("toggles look option and removes a slot from the slot card", async () => {
    mockSetupHandlers({ documentId: "doc-1", withExistingPositions: true });
    const user = userEvent.setup();
    renderPositions();

    const lookSegment = await screen.findByTestId("slot-look-1");
    await user.click(
      lookSegment.querySelector('[title="Kèm chức danh"]') ?? lookSegment,
    );

    const removeBtn = await screen.findByTestId("slot-remove-1");
    await user.click(removeBtn);

    expect(screen.queryByTestId("slot-remove-1")).toBeNull();
    expect(screen.getByTestId("positions-save")).toBeDisabled();
  });

  it("displays translated error when save is rejected with DOCUMENT_FROZEN", async () => {
    mockSetupHandlers({ saveErrorCode: "DOCUMENT_FROZEN" });
    const user = userEvent.setup();
    renderPositions();

    await user.click(await screen.findByTestId("positions-suggest"));
    await user.click(screen.getByTestId("positions-save"));
    await user.click(await screen.findByTestId("positions-preview-confirm"));

    expect(await screen.findByText(/Tài liệu đã được khoá để ký/)).toBeTruthy();
  });
});
