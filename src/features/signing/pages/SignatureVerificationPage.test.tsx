import { describe, expect, it } from "vitest";
import "../test/mock-pdf";
import { fireEvent, screen } from "@testing-library/react";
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

  it("finds a completed contract by code and verifies both signatures automatically", async () => {
    let verificationStarts = 0;
    let verificationReads = 0;
    server.use(
      http.get("*/api/v1/signing-sessions", () =>
        ok([
          {
            id: "sess-1",
            contractId: "c-1",
            contractCode: "HD-001",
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
      http.post("*/api/v1/verifications", () => {
        verificationStarts++;
        return ok({ id: "ver-1", status: "VERIFYING" }, { status: 202 });
      }),
      http.get("*/api/v1/verifications/:id", () =>
        ok({
          id: "ver-1",
          documentId: "doc-1",
          signingSessionId: "sess-1",
          evidenceId: null,
          kind: "SIGNATURE",
          status: verificationReads++ === 0 ? "VERIFYING" : "VERIFIED",
          organizationId: "B010",
          evidence: {
            checkedAt: "2026-12-01T11:05:00Z",
            contentIntact: true,
            certificateStatus: "NOT_CHECKED",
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
    expect(screen.queryByTestId("verification-layout")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Xác minh chữ ký" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Chọn tệp PDF" }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Chọn tệp PDF để kiểm tra"),
    ).toBeInTheDocument();
    const search = screen.getByRole("combobox", { name: "Tìm hợp đồng đã ký" });
    const user = userEvent.setup();
    await user.type(search, "HD-001");
    await user.click(await screen.findByText("Hợp đồng phần mềm (HD-001)"));
    expect(await screen.findByTestId("verification-layout")).toBeTruthy();
    expect(
      await screen.findByText(
        /Hợp đồng đã đủ chữ ký, có hiệu lực từ/,
        {},
        { timeout: 3500 },
      ),
    ).toBeTruthy();
    expect(verificationStarts).toBe(1);
    expect(await screen.findAllByText("Hợp lệ")).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: "Xác minh chữ ký" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Ký mô phỏng")).toBeInTheDocument();
    await user.click(screen.getAllByText("Chi tiết kỹ thuật")[0]);
    expect(
      screen.queryByText("Chưa kiểm tra chứng thư số"),
    ).not.toBeInTheDocument();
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
    await userEvent.click(
      await screen.findByRole("button", { name: "Xác minh chữ ký" }),
    );
    expect(await screen.findByText("Hợp đồng chưa đủ chữ ký")).toBeTruthy();
  });

  it("opens the contract result when the selected signed export matches the sealed PDF", async () => {
    let checkedHash = "";
    const documentSha256 = "a".repeat(64);
    server.use(
      http.get("*/api/v1/signing-sessions", () => ok([])),
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok({ ...buildCompletedSession(), documentSha256 }),
      ),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/verifications", () => fail(422, "NOTHING_TO_VERIFY")),
      http.get("*/api/v1/public/verify", ({ request }) => {
        const url = new URL(request.url);
        checkedHash = url.searchParams.get("hash") ?? "";
        return ok({
          status: "VALID",
          sha256: checkedHash,
          documentSha256,
          level: "SIMULATED",
          contractId: "c-1",
          documentId: "doc-1",
        });
      }),
    );

    const user = userEvent.setup();
    renderVerify("/verify");

    const input = (await screen.findByLabelText(
      "Chọn tệp PDF để kiểm tra",
    )) as HTMLInputElement;
    const pdfFile = new File(["%PDF-1.4 demo content"], "contract.pdf", {
      type: "application/pdf",
    });
    await user.upload(input, pdfFile);
    expect(screen.getByTitle("contract.pdf")).toBeInTheDocument();
    expect(checkedHash).toBe("");
    await user.click(screen.getByRole("button", { name: "Xác minh chữ ký" }));
    expect(
      await screen.findByTestId("verification-layout"),
    ).toBeInTheDocument();
    expect(checkedHash).toMatch(/^[a-f0-9]{64}$/);
    expect(checkedHash).not.toBe(documentSha256);
  });

  it("shows a non-PDF drop result without reusing the open contract result", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions", () => ok([])),
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(buildCompletedSession()),
      ),
      http.get("*/api/v1/contracts/:id", () => fail(404, "NOT_FOUND")),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post("*/api/v1/verifications", () => fail(422, "NOTHING_TO_VERIFY")),
    );

    renderVerify("/verify/c-1");

    expect(
      await screen.findByTestId("verification-layout"),
    ).toBeInTheDocument();
    const txtFile = new File(["not a pdf"], "notes.txt", {
      type: "text/plain",
    });
    fireEvent.drop(screen.getByRole("button", { name: "Chọn tệp PDF" }), {
      dataTransfer: { files: [txtFile] },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Xác minh chữ ký" }),
    );

    expect(await screen.findByText("Đây không phải tệp PDF.")).toBeTruthy();
    expect(screen.queryByTestId("verification-layout")).not.toBeInTheDocument();
  });
});
