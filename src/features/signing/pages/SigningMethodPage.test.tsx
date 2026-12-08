import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        fail(404, "DEVICE_CHALLENGE_NOT_FOUND"),
      ),
    );
  });
  it.each(["CURRENT", "SIGNED"] as const)(
    "returns to the sequence when the user's step is signed and the following step is %s",
    async (step2Status) => {
      server.use(
        http.get("*/api/v1/signing-sessions/:id", () =>
          ok(buildSession({ step1Status: "SIGNED", step2Status })),
        ),
        http.get("*/api/v1/contracts/:id", () =>
          ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
        ),
        http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
      );

      renderMethod("/contracts/c-1/signing/1", buyerUser);
      expect(await screen.findByText("Sequence route")).toBeTruthy();
    },
  );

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

  it("opens the signing position and keeps the document hash in collapsed technical details", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok({
          ...buildSession(),
          signaturePositions: [
            {
              signerUserId: "u-owner",
              page: 2,
              x: 0.2,
              y: 0.7,
              width: 0.25,
              height: 0.1,
            },
          ],
        }),
      ),
      http.get("*/api/v1/contracts/:id", () =>
        ok({ id: "c-1", state: "SIGNING", valueVnd: "500000000" }),
      ),
      http.get("*/api/v1/documents/:id", () => fail(404, "NOT_FOUND")),
    );
    const user = userEvent.setup();
    renderMethod("/contracts/c-1/signing/1", buyerUser);

    const details = await screen.findByRole("button", {
      name: "Chi tiết kỹ thuật",
    });
    expect(details).toHaveAttribute("aria-expanded", "false");
    await user.click(details);
    expect(screen.getByText("d".repeat(64))).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Xem vị trí ký trên trang 2" }),
    );
    expect(
      await screen.findByTestId("consent-signature-slot"),
    ).toBeInTheDocument();
  });

  it.each([false, true])(
    "submits an image signature and returns to the sequence (final signer: %s)",
    async (finalSigner) => {
      const initial = buildSession({
        step1Status: finalSigner ? "SIGNED" : "CURRENT",
        step2Status: finalSigner ? "CURRENT" : "WAITING",
        digitalRequired: false,
      });
      const afterSign = buildSession({
        step1Status: "SIGNED",
        step2Status: finalSigner ? "SIGNED" : "CURRENT",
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
      renderMethod(
        `/contracts/c-1/signing/${finalSigner ? 2 : 1}`,
        finalSigner ? supplierUser : buyerUser,
      );

      await user.click(await screen.findByText("Ảnh chữ ký"));
      await user.click(screen.getByTestId("sign-now"));

      expect(await screen.findByText("Sequence route")).toBeTruthy();
      expect(captured.body?.method).toBe("IMAGE");
      expect(captured.body?.deviceApproval).toBe(false);
      expect(captured.body?.documentSha256).toBe("d".repeat(64));
    },
  );

  it.each([
    ["USB token", "USB_TOKEN", false],
    ["VNPT SmartCA", "VNPT_SMARTCA", false],
    ["Viettel MySign", "VIETTEL_MYSIGN", false],
    ["VNPT SmartCA", "VNPT_SMARTCA", true],
  ])(
    "waits for confirmation in the separate device page for %s (%s, blocked: %s)",
    async (label, method, blocked) => {
      const session = buildSession({
        step1Status: "SIGNED",
        step2Status: "CURRENT",
      });
      let completedInDeviceTab = false;
      let requested = false;
      const deviceLocation = vi.fn();
      const openTab = vi.spyOn(window, "open").mockImplementation(() => {
        expect(requested).toBe(false);
        return blocked
          ? null
          : ({
              closed: false,
              document: { body: {} },
              location: { replace: deviceLocation },
              close: vi.fn(),
            } as unknown as Window);
      });
      const afterSign = buildSession({
        step1Status: "SIGNED",
        step2Status: "SIGNED",
      });

      server.use(
        http.get("*/api/v1/signing-sessions/:id", () =>
          ok(completedInDeviceTab ? afterSign : session),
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
        http.get(
          "*/api/v1/signing-sessions/:id/steps/:step/challenge",
          ({ request }) => {
            expect(new URL(request.url).searchParams.get("view")).toBe(
              "status",
            );
            return requested
              ? ok({
                  status: "PENDING",
                  code: "4821",
                  method,
                  transactionId: "tx-99",
                  expiresAt: "2099-01-01T00:00:00Z",
                })
              : fail(404, "DEVICE_CHALLENGE_NOT_FOUND");
          },
        ),
      );

      const user = userEvent.setup();
      renderMethod("/contracts/c-1/signing/2", supplierUser);

      await user.click(await screen.findByText(label));
      await user.click(await screen.findByTestId("sign-now"));
      expect(openTab).toHaveBeenCalledOnce();
      expect(openTab).toHaveBeenCalledWith("about:blank", "_blank");
      expect(await screen.findByTestId("remote-waiting")).toBeTruthy();
      if (blocked) {
        const fallback = await screen.findByTestId("remote-open-device");
        expect(fallback).toHaveAttribute(
          "href",
          "/device/confirm/sess-1/2/tx-99",
        );
        expect(fallback).toHaveAttribute("target", "_blank");
        expect(fallback).toHaveAccessibleName("Mở thiết bị mô phỏng");
      } else {
        await waitFor(() =>
          expect(deviceLocation).toHaveBeenCalledWith(
            `${window.location.origin}/device/confirm/sess-1/2/tx-99`,
          ),
        );
        expect(
          screen.queryByTestId("remote-open-device"),
        ).not.toBeInTheDocument();
      }
      expect(screen.queryByText("4821")).not.toBeInTheDocument();
      expect(
        screen.getByTestId("remote-waiting").querySelector("canvas"),
      ).toBeNull();
      expect(
        screen.queryByTestId("device-confirm-code"),
      ).not.toBeInTheDocument();
      completedInDeviceTab = true;
      expect(await screen.findByText("Sequence route")).toBeTruthy();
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
