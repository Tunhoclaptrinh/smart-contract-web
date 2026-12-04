import { beforeEach, describe, expect, it } from "vitest";
import "../test/mock-pdf";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import SigningMethodPage from "./SigningMethodPage";

const PERMS = ["signing:sign", "signing:verify"];
const buyerUser = testUser({ id: "u-owner", permissions: PERMS });
const supplierUser = testUser({
  id: "u-supplier",
  role: "SUPPLIER",
  organizationId: "S015",
  partyId: "S015",
  permissions: PERMS,
});

function buildSession(overrides?: {
  step1Status?: "CURRENT" | "SIGNED";
  step2Status?: "WAITING" | "CURRENT" | "SIGNED";
  digitalRequired?: boolean;
}) {
  return {
    id: "sess-1",
    contractId: "c-1",
    organizationId: "B010",
    documentId: "doc-1",
    documentSha256: "d".repeat(64),
    digitalSignatureRequired: overrides?.digitalRequired ?? true,
    status:
      overrides?.step1Status === "SIGNED" && overrides?.step2Status === "SIGNED"
        ? "COMPLETED"
        : "IN_PROGRESS",
    steps: [
      {
        stepNo: 1,
        signerUserId: "u-owner",
        signerName: "Nguyễn Văn An",
        party: "BUYER",
        organizationId: "B010",
        status: overrides?.step1Status ?? "CURRENT",
        method: overrides?.step1Status === "SIGNED" ? "USB_TOKEN" : null,
        signedAt:
          overrides?.step1Status === "SIGNED" ? "2026-12-01T10:00:00Z" : null,
        proof: null,
      },
      {
        stepNo: 2,
        signerUserId: "u-supplier",
        signerName: "Trần Minh",
        party: "SUPPLIER",
        organizationId: "S015",
        status: overrides?.step2Status ?? "WAITING",
        method: overrides?.step2Status === "SIGNED" ? "VNPT_SMARTCA" : null,
        signedAt:
          overrides?.step2Status === "SIGNED" ? "2026-12-01T11:00:00Z" : null,
        proof: null,
      },
    ],
    contractSnapshot: {
      contract: {
        id: "c-1",
        code: "HD-001",
        title: "Hợp đồng mẫu",
        valueVnd: "500000000",
      },
      parties: {
        buyer: { id: "B010", name: "Nova An" },
        supplier: { id: "S015", name: "Phú Minh" },
      },
      ruleSet: { id: "R_GOODS_STD", version: "1.0.0" },
    },
  };
}

function renderMethod(path: string, user = buyerUser) {
  return renderWithApp(
    <Routes>
      <Route
        path="/contracts/:contractId/signing/:stepNo"
        element={<SigningMethodPage />}
      />
      <Route
        path="/contracts/:contractId/signing"
        element={<p>Sequence route</p>}
      />
      <Route path="/verify/:contractId" element={<p>Verification route</p>} />
    </Routes>,
    { user, path },
  );
}

describe("SigningMethodPage", () => {
  beforeEach(() => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        fail(404, "DEVICE_CHALLENGE_NOT_FOUND"),
      ),
    );
  });
  it("redirects to verification when the user's step is already SIGNED", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(buildSession({ step1Status: "SIGNED", step2Status: "CURRENT" })),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
    );

    renderMethod("/contracts/c-1/signing/1", buyerUser);
    expect(await screen.findByText("Verification route")).toBeTruthy();
  });

  it("redirects to sequence when inspecting another signer's step", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(buildSession({ step1Status: "CURRENT", step2Status: "WAITING" })),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
    );

    renderMethod("/contracts/c-1/signing/2", buyerUser);
    expect(await screen.findByText("Sequence route")).toBeTruthy();
  });

  it("submits an image signature and moves to sequence when the next signer remains", async () => {
    const initial = buildSession({
      step1Status: "CURRENT",
      step2Status: "WAITING",
      digitalRequired: false,
    });
    const afterSign = buildSession({
      step1Status: "SIGNED",
      step2Status: "CURRENT",
    });
    const captured: { body?: Record<string, unknown> } = {};

    server.use(
      http.get("*/api/v1/signing-sessions/:id", () => ok(initial)),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post(
        "*/api/v1/signing-sessions/:id/steps/:step/sign",
        async ({ request }) => {
          captured.body = (await request.json()) as Record<string, unknown>;
          return ok({ status: "SIGNED", session: afterSign });
        },
      ),
    );

    const user = userEvent.setup();
    renderMethod("/contracts/c-1/signing/1", buyerUser);

    await user.click(await screen.findByText("Ảnh chữ ký"));
    await user.click(screen.getByTestId("sign-now"));

    expect(await screen.findByText("Sequence route")).toBeTruthy();
    expect(captured.body?.method).toBe("IMAGE");
    expect(captured.body?.deviceApproval).toBe(false);
    expect(captured.body?.documentSha256).toBe("d".repeat(64));
  });

  it.each([
    ["USB token", "USB_TOKEN"],
    ["VNPT SmartCA", "VNPT_SMARTCA"],
    ["Viettel MySign", "VIETTEL_MYSIGN"],
  ])(
    "requires the PIN on the simulated device for %s",
    async (label, method) => {
      const session = buildSession({
        step1Status: "SIGNED",
        step2Status: "CURRENT",
      });
      let approvedCode: string | null = null;
      let requested = false;
      const afterSign = buildSession({
        step1Status: "SIGNED",
        step2Status: "SIGNED",
      });

      server.use(
        http.get("*/api/v1/signing-sessions/:id", () =>
          ok(approvedCode === "4821" ? afterSign : session),
        ),
        http.get("*/api/v1/contracts/:id", () =>
          ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
        ),
        http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
        http.post(
          "*/api/v1/signing-sessions/:id/steps/:step/sign",
          async ({ request }) => {
            const input = await request.json();
            expect(input).toMatchObject({ method, deviceApproval: true });
            requested = true;
            return ok(
              {
                status: "PENDING_PROVIDER",
                requestId: "req-99",
                transactionId: "tx-99",
                stepNo: 2,
              },
              { status: 202 },
            );
          },
        ),
        http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
          requested
            ? ok({
                status: "PENDING",
                code: "4821",
                method,
                expiresAt: "2099-01-01T00:00:00Z",
              })
            : fail(404, "DEVICE_CHALLENGE_NOT_FOUND"),
        ),
        http.post(
          "*/api/v1/signing-sessions/:id/steps/:step/challenge",
          async ({ request }) => {
            const body = (await request.json()) as { code: string };
            approvedCode = body.code;
            return body.code === "4821"
              ? ok({ status: "APPROVED" })
              : fail(422, "DEVICE_CODE_INVALID");
          },
        ),
      );

      const user = userEvent.setup();
      renderMethod("/contracts/c-1/signing/2", supplierUser);

      await user.click(await screen.findByText(label));
      await user.click(await screen.findByTestId("sign-now"));
      expect(await screen.findByTestId("remote-waiting")).toBeTruthy();
      expect(await screen.findByTestId("remote-code")).toHaveTextContent(
        "4821",
      );
      expect(screen.getByTestId("remote-cancel")).toBeDisabled();

      await user.click(await screen.findByTestId("remote-open-device"));
      const input = await screen.findByLabelText("Nhập mã xác nhận bốn chữ số");
      await waitFor(() =>
        expect(screen.getByTestId("device-code")).toHaveTextContent("4821"),
      );
      if (method === "USB_TOKEN") {
        expect(input).toBeDisabled();
        await user.click(screen.getByTestId("device-insert-token"));
      }
      await waitFor(() => expect(input).toBeEnabled());
      await user.type(input, "4821");
      await user.click(screen.getByRole("button", { name: "Xác nhận mã" }));
      expect(await screen.findByText("Verification route")).toBeTruthy();
      expect(approvedCode).toBe("4821");
    },
  );

  it("allows step 2 signer to reject and request document changes", async () => {
    const session = buildSession({
      step1Status: "SIGNED",
      step2Status: "CURRENT",
    });
    let reasonSent = "";

    server.use(
      http.get("*/api/v1/signing-sessions/:id", () => ok(session)),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      http.post(
        "*/api/v1/signing-sessions/:id/steps/:step/reject",
        async ({ request }) => {
          const body = (await request.json()) as { reason: string };
          reasonSent = body.reason;
          return ok({ ...session, status: "CHANGES_REQUIRED" });
        },
      ),
    );

    const user = userEvent.setup();
    renderMethod("/contracts/c-1/signing/2", supplierUser);

    await user.click(await screen.findByTestId("signing-reject-open"));
    await user.type(
      await screen.findByTestId("signing-reject-reason"),
      "Sai điều khoản phạt",
    );
    await user.click(screen.getByTestId("signing-reject-confirm"));

    expect(await screen.findByText("Sequence route")).toBeTruthy();
    expect(reasonSent).toBe("Sai điều khoản phạt");
  });
});
