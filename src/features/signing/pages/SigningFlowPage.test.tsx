import { describe, expect, it } from "vitest";
import "../test/mock-pdf";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import SigningFlowPage from "./SigningFlowPage";

const VERIFY_SIGN = ["signing:verify", "signing:sign", "signing:cancel"];
const buyer = testUser({ id: "u-owner", permissions: VERIFY_SIGN });

function renderFlow(user = buyer) {
  server.use(http.get("*/api/v1/auth/demo-accounts", () => ok([])));
  return renderWithApp(
    <Routes>
      <Route
        path="/contracts/:contractId/signing"
        element={<SigningFlowPage />}
      />
      <Route
        path="/contracts/:contractId/signing/:stepNo"
        element={<p>Signing method route</p>}
      />
      <Route path="/verify/:contractId" element={<p>Verification route</p>} />
      <Route
        path="/contracts/:contractId/sign-positions"
        element={<p>Signature positions route</p>}
      />
    </Routes>,
    { user, path: "/contracts/c-1/signing" },
  );
}

const sessionPayload = (overrides?: {
  status?: "IN_PROGRESS" | "CHANGES_REQUIRED" | "COMPLETED";
  step1Signed?: boolean;
  step2Signed?: boolean;
}) => ({
  id: "sess-1",
  contractId: "c-1",
  organizationId: "B010",
  documentId: "doc-1",
  documentSha256: "e".repeat(64),
  digitalSignatureRequired: true,
  status: overrides?.status ?? "IN_PROGRESS",
  steps: [
    {
      stepNo: 1,
      signerUserId: "u-owner",
      signerName: "Nguyễn Văn An",
      party: "BUYER",
      organizationId: "B010",
      status: overrides?.step1Signed ? "SIGNED" : "CURRENT",
      method: overrides?.step1Signed ? "USB_TOKEN" : null,
      signedAt: overrides?.step1Signed ? "2026-12-01T10:00:00Z" : null,
      proof: null,
    },
    {
      stepNo: 2,
      signerUserId: "u-supplier",
      signerName: "Trần Minh",
      party: "SUPPLIER",
      organizationId: "S015",
      status: overrides?.step2Signed
        ? "SIGNED"
        : overrides?.step1Signed
          ? "CURRENT"
          : "WAITING",
      method: overrides?.step2Signed ? "VNPT_SMARTCA" : null,
      signedAt: overrides?.step2Signed ? "2026-12-01T11:00:00Z" : null,
      proof: null,
    },
  ],
  contractSnapshot: {
    contract: {
      id: "c-1",
      code: "HD-001",
      title: "Hợp đồng cung cấp thiết bị",
      valueVnd: "1500000000",
    },
    parties: {
      buyer: { id: "B010", name: "Nova An" },
      supplier: { id: "S015", name: "Phú Minh" },
    },
  },
});

describe("SigningFlowPage", () => {
  it("shows the account name instead of a signer ID and keeps the signing order", async () => {
    const payload = sessionPayload();
    payload.steps[0].signerName = "u-owner";
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () => ok(payload)),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "1500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
    );
    renderFlow(
      testUser({
        id: "u-owner",
        displayName: "Chu Văn An",
        permissions: VERIFY_SIGN,
      }),
    );
    expect(await screen.findByText(/Bên mua.*Chu Văn An/)).toBeInTheDocument();
    expect(screen.queryByText(/u-owner/)).not.toBeInTheDocument();
    expect(screen.getByTestId("flow-sign-now")).toHaveAttribute(
      "href",
      "/contracts/c-1/signing/1",
    );
    expect(payload.steps[0].signerUserId).toBe("u-owner");
  });
  it("renders permission guard if user lacks signing:verify", () => {
    renderFlow(testUser({ permissions: ["contracts:read"] }));
    expect(screen.queryByTestId("flow-sign-now")).toBeNull();
  });

  it("opens position confirmation before creating a session for an AGREED contract", async () => {
    let created = false;
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        created ? ok(sessionPayload()) : fail(404, "SIGNING_NOT_FOUND"),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({
          id: "c-1",
          code: "HD-001",
          title: "Hợp đồng cung cấp thiết bị",
          state: "AGREED",
          type: "GOODS_SUPPLY",
          organizationId: "B010",
          supplierId: "S015",
          buyerName: "Nova An",
          supplierName: "Phú Minh",
          valueVnd: "1500000000",
          startDate: "2026-12-01",
          endDate: "2027-06-30",
          version: 1,
          updatedAt: "2026-12-01T10:00:00Z",
        }),
      ),
      http.get("*/api/v1/signing-sessions/contracts/:contractId/setup", () =>
        ok({
          title: "Hợp đồng cung cấp thiết bị",
          status: "AGREED",
          documentId: "doc-1",
          signers: [
            {
              stepNo: 1,
              signerUserId: "u-owner",
              signerName: "Nguyễn Văn An",
              party: "BUYER",
              organizationId: "B010",
            },
          ],
        }),
      ),
      http.get("*/api/v1/documents/:id", () =>
        ok({
          id: "doc-1",
          name: "HD-001.pdf",
          contractId: "c-1",
          organizationId: "B010",
          sha256: "a".repeat(64),
          purpose: "PRIMARY",
          size: 500,
          mediaType: "application/pdf",
          kind: "PDF",
          frozen: false,
          sealed: false,
          sealedAt: null,
        }),
      ),
      http.post("*/api/v1/signing-sessions", () => {
        created = true;
        return ok(sessionPayload());
      }),
    );

    const user = userEvent.setup();
    renderFlow();

    const startBtn = await screen.findByTestId("start-signing-session");
    await user.click(startBtn);

    expect(await screen.findByText("Signature positions route")).toBeTruthy();
    expect(created).toBe(false);
  });

  it("displays whole-VND amount via Money and disabled cancel button with unavailable tooltip", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () => ok(sessionPayload())),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
    );

    renderFlow();

    expect(await screen.findByTestId("money-value")).toHaveTextContent(
      /1[.,]5\s*tỷ/i,
    );
    expect(
      screen.getByRole("button", { name: /Hủy yêu cầu ký/ }),
    ).toBeDisabled();
  });

  it("shows Verification CTA when all steps are SIGNED", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(
          sessionPayload({
            status: "COMPLETED",
            step1Signed: true,
            step2Signed: true,
          }),
        ),
      ),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
    );

    renderFlow();

    const link = await screen.findByRole("link", {
      name: /Xem kết quả kiểm tra chữ ký/,
    });
    expect(link).toHaveAttribute("href", "/verify/c-1");
  });

  it("allows regenerating PDF and correcting session when status is CHANGES_REQUIRED", async () => {
    let corrected = false;
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(
          corrected
            ? sessionPayload({ status: "IN_PROGRESS" })
            : sessionPayload({ status: "CHANGES_REQUIRED" }),
        ),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "1500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/signing-sessions/contracts/:id/document", () =>
        ok({
          id: "doc-new",
          name: "HD-001.pdf",
          contractId: "c-1",
          organizationId: "B010",
          sha256: "f".repeat(64),
          purpose: "PRIMARY",
          size: 800,
          mediaType: "application/pdf",
          kind: "PDF",
          frozen: false,
          sealed: false,
          sealedAt: null,
        }),
      ),
      http.post("*/api/v1/signing-sessions/:id/correct", () => {
        corrected = true;
        return ok(sessionPayload({ status: "IN_PROGRESS" }));
      }),
    );

    const user = userEvent.setup();
    renderFlow();

    const fixBtn = await screen.findByTestId("correct-signing-session");
    await user.click(fixBtn);

    expect(await screen.findByTestId("flow-sign-now")).toBeTruthy();
  });
});
