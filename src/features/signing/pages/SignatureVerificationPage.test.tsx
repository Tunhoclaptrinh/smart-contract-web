import { describe, expect, it } from "vitest";
import "../test/mock-pdf";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import SignatureVerificationPage from "./SignatureVerificationPage";

const auditor = testUser({ id: "u-owner", permissions: ["signing:verify"] });

function buildCompletedSession() {
  return {
    id: "sess-1",
    contractId: "c-1",
    organizationId: "B010",
    documentId: "doc-1",
    documentSha256: "a".repeat(64),
    digitalSignatureRequired: true,
    status: "COMPLETED",
    steps: [
      {
        stepNo: 1,
        signerUserId: "u-owner",
        signerName: "Nguyễn Văn An",
        party: "BUYER",
        organizationId: "B010",
        status: "SIGNED",
        method: "USB_TOKEN",
        signedAt: "2026-12-01T10:00:00Z",
        proof: {
          provider: "LOCAL_ED25519",
          payload: {},
          keyFingerprint: "fp-buyer-123",
        },
      },
      {
        stepNo: 2,
        signerUserId: "u-supplier",
        signerName: "Trần Minh",
        party: "SUPPLIER",
        organizationId: "S015",
        status: "SIGNED",
        method: "VNPT_SMARTCA",
        signedAt: "2026-12-01T11:00:00Z",
        proof: {
          provider: "LOCAL_ED25519",
          payload: {},
          keyFingerprint: "fp-sup-456",
        },
      },
    ],
    contractSnapshot: {
      contract: {
        id: "c-1",
        code: "HD-001",
        title: "Hợp đồng phần mềm",
        valueVnd: "2000000000",
      },
      parties: {
        buyer: { id: "B010", name: "Nova An" },
        supplier: { id: "S015", name: "Phú Minh" },
      },
      milestones: [
        { sequence: 1, name: "Ký" },
        { sequence: 2, name: "Giao" },
      ],
    },
  };
}

function renderVerify(path = "/verify/c-1", user = auditor) {
  return renderWithApp(
    <Routes>
      <Route path="/verify" element={<SignatureVerificationPage />} />
      <Route
        path="/verify/:contractId"
        element={<SignatureVerificationPage />}
      />
      <Route path="/contracts/:id" element={<p>Contract milestones route</p>} />
    </Routes>,
    { user, path },
  );
}

describe("SignatureVerificationPage", () => {
  it("renders permission guard without signing:verify", () => {
    renderVerify("/verify/c-1", testUser({ permissions: ["contracts:read"] }));
    expect(screen.queryByTestId("verification-layout")).toBeNull();
  });

  it("redirects /verify to first completed signing session from GET /signing-sessions", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions", () =>
        ok([
          {
            id: "sess-1",
            contractId: "c-1",
            title: "Hợp đồng phần mềm",
            status: "COMPLETED",
            nextSignerName: null,
            userStepStatus: "SIGNED",
          },
        ]),
      ),
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(buildCompletedSession()),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({
          id: "c-1",
          code: "HD-001",
          state: "ACTIVE",
          activatedAt: "2026-12-01T11:00:00Z",
        }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/verifications", () =>
        ok({
          id: "ver-1",
          documentId: "doc-1",
          signingSessionId: "sess-1",
          evidenceId: null,
          kind: "SIGNATURE",
          status: "VERIFIED",
          organizationId: "B010",
          evidence: {
            checkedAt: "2026-12-01T11:05:00Z",
            contentIntact: true,
            certificateStatus: "VALID",
            mode: "SIMULATED",
            revocationChecked: true,
            timestampVerified: true,
            invoiceLookup: null,
            signatures: [
              { stepNo: 1, signerUserId: "u-owner", cryptoValid: true },
              { stepNo: 2, signerUserId: "u-supplier", cryptoValid: true },
            ],
          },
        }),
      ),
      http.get("*/api/v1/verifications/:id", () =>
        ok({
          id: "ver-1",
          documentId: "doc-1",
          signingSessionId: "sess-1",
          evidenceId: null,
          kind: "SIGNATURE",
          status: "VERIFIED",
          organizationId: "B010",
          evidence: {
            checkedAt: "2026-12-01T11:05:00Z",
            contentIntact: true,
            certificateStatus: "VALID",
            mode: "SIMULATED",
            revocationChecked: true,
            timestampVerified: true,
            invoiceLookup: null,
            signatures: [
              { stepNo: 1, signerUserId: "u-owner", cryptoValid: true },
              { stepNo: 2, signerUserId: "u-supplier", cryptoValid: true },
            ],
          },
        }),
      ),
    );

    renderVerify("/verify");
    expect(await screen.findByTestId("verification-layout")).toBeTruthy();
    expect(
      screen.getByText(/Hợp đồng đã đủ chữ ký, có hiệu lực từ/),
    ).toBeTruthy();
  });

  it("renders INCOMPLETE banner when a session is still awaiting signatures", async () => {
    const partial = buildCompletedSession();
    partial.status = "IN_PROGRESS";
    partial.steps[1].status = "CURRENT" as unknown as "SIGNED";
    partial.steps[1].proof =
      null as unknown as (typeof partial.steps)[0]["proof"];

    server.use(
      http.get("*/api/v1/signing-sessions", () => ok([])),
      http.get("*/api/v1/signing-sessions/:id", () => ok(partial)),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/verifications", () => fail(422, "NOTHING_TO_VERIFY")),
    );

    renderVerify("/verify/c-1");
    expect(await screen.findByText("Hợp đồng chưa đủ chữ ký")).toBeTruthy();
  });

  it("checks dropped PDF via Web Crypto SHA-256 + GET /public/verify", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions", () => ok([])),
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(buildCompletedSession()),
      ),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/verifications", () => fail(422, "NOTHING_TO_VERIFY")),
      http.get("*/api/v1/public/verify", ({ request }) => {
        const url = new URL(request.url);
        return ok({
          status: "VALID",
          sha256: url.searchParams.get("hash") ?? "",
          level: "SIMULATED",
          contractId: "c-1",
          documentId: "doc-1",
        });
      }),
    );

    const user = userEvent.setup();
    renderVerify("/verify/c-1");

    const input = (await screen.findByLabelText(
      "Chọn tệp PDF để kiểm tra",
    )) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4 demo content"], "contract.pdf", {
      type: "application/pdf",
    });
    await user.upload(input, pdfFile);

    await waitFor(() =>
      expect(screen.getByText(/Tài liệu khớp mã băm/)).toBeTruthy(),
    );
  });

  it("rejects non-PDF upload immediately as NOT_PDF", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions", () => ok([])),
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(buildCompletedSession()),
      ),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/verifications", () => fail(422, "NOTHING_TO_VERIFY")),
    );

    const user = userEvent.setup({ applyAccept: false });
    renderVerify("/verify/c-1");

    const input = (await screen.findByLabelText(
      "Chọn tệp PDF để kiểm tra",
    )) as HTMLInputElement;
    const txtFile = new File(["not a pdf"], "notes.txt", {
      type: "text/plain",
    });
    await user.upload(input, txtFile);

    expect(await screen.findByText("Đây không phải tệp PDF.")).toBeTruthy();
  });
});
