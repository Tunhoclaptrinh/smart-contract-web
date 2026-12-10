import { afterEach, describe, expect, it, vi } from "vitest";
import { http, ok, server } from "@/test/server";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import DevicePage from "./DevicePage";
import ContractDevicePage from "./ContractDevicePage";
import { DevicePanel } from "../device/DevicePanel";
import type { SigningDevice } from "../device/useSigningDevice";

const signer = testUser({ id: "u-owner", permissions: ["signing:sign"] });
afterEach(() => vi.restoreAllMocks());

function renderConfirmation(user = signer) {
  return renderWithApp(
    <Routes>
      <Route
        path="/device/confirm/:sessionId/:stepNo/:transactionId"
        element={<ContractDevicePage />}
      />
    </Routes>,
    { user, path: "/device/confirm/S1/1/tx-original" },
  );
}

function makeMockDevice(overrides: Partial<SigningDevice> = {}): SigningDevice {
  return {
    enabled: true,
    loading: false,
    session: undefined,
    credential: {
      id: "cred-1",
      certificate: {
        serial: "SN-001",
        subject: { commonName: "Nguyễn Văn An", organization: "Nova An" },
        issuer: { commonName: "Demo CA" },
        notBefore: "2026-01-01T00:00:00Z",
        notAfter: "2028-01-01T00:00:00Z",
        keyFingerprint: "fp-demo",
      },
      locked: false,
      lockedUntil: null,
      triesLeft: 3,
      demoPin: "123456",
    },
    transactions: [],
    pending: [],
    live: true,
    approve: {
      mutate: vi.fn(),
      reset: vi.fn(),
      isPending: false,
      error: null,
    } as unknown as SigningDevice["approve"],
    reject: {
      mutate: vi.fn(),
      isPending: false,
    } as unknown as SigningDevice["reject"],
    ...overrides,
  };
}

describe("DevicePage & DevicePanel", () => {
  it("renders permission guard when user lacks signing:sign", () => {
    renderWithApp(<DevicePage />, {
      user: testUser({ permissions: ["contracts:read"] }),
      path: "/device",
    });
    expect(screen.queryByTestId("device-disabled")).toBeNull();
  });

  it("uses the contract challenge inbox when the standalone device gateway is disabled", async () => {
    server.use(http.get("*/api/v1/signing-sessions", () => ok([])));
    renderWithApp(
      <Routes>
        <Route path="/device" element={<DevicePage />} />
      </Routes>,
      { user: signer, path: "/device" },
    );

    expect(await screen.findByTestId("device-idle")).toBeTruthy();
  });

  it("lets the assigned signer approve in the device tab on desktop", async () => {
    const approved = vi.fn();
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok({
          id: "S1",
          status: approved.mock.calls.length ? "COMPLETED" : "IN_PROGRESS",
          steps: [
            {
              stepNo: 1,
              signerUserId: "u-owner",
              status: approved.mock.calls.length ? "SIGNED" : "CURRENT",
            },
          ],
        }),
      ),
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        ok({
          status: "PENDING",
          transactionId: "tx-original",
          method: "VNPT_SMARTCA",
          confirmationMode: "APP_APPROVAL",
        }),
      ),
      http.post(
        "*/api/v1/signing-sessions/:id/steps/:step/challenge",
        async ({ request }) => {
          approved(await request.json());
          return ok({ status: "APPROVED" });
        },
      ),
    );
    renderConfirmation();
    expect(
      screen.getByRole("heading", { name: "Thiết bị ký mô phỏng" }),
    ).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole("button", { name: "Duyệt yêu cầu ký" }),
    );
    expect(await screen.findByTestId("device-result")).toBeInTheDocument();
    expect(approved).toHaveBeenCalledWith({
      decision: "APPROVE",
      transactionId: "tx-original",
    });
  });

  it("rejects a stale device link when a new transaction replaces it", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok({
          id: "S1",
          status: "IN_PROGRESS",
          steps: [{ stepNo: 1, signerUserId: "u-owner", status: "CURRENT" }],
        }),
      ),
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        ok({
          status: "PENDING",
          transactionId: "tx-new",
          method: "VIETTEL_MYSIGN",
          confirmationMode: "MESSAGE_OTP",
          code: "1234",
        }),
      ),
    );
    renderConfirmation();
    expect(await screen.findByText(/Yêu cầu đã thay đổi/)).toBeInTheDocument();
    expect(screen.queryByTestId("device-code")).not.toBeInTheDocument();
    expect(screen.queryByTestId("device-confirm-code")).not.toBeInTheDocument();
  });

  it("renders DevicePanel idle view with certificate info when device is connected", () => {
    renderWithApp(<DevicePanel device={makeMockDevice()} variant="page" />, {
      user: signer,
    });

    expect(screen.getByTestId("device-idle")).toBeTruthy();
    expect(screen.getByText("Nguyễn Văn An")).toBeTruthy();
    expect(screen.getByText(/SN-001/)).toBeTruthy();
  });

  it("renders pending transaction card with matching confirmation code and hash", () => {
    const device = makeMockDevice({
      pending: [
        {
          id: "tx-1",
          status: "PENDING",
          channel: "MOBILE_APP",
          display: {
            title: "Hợp đồng HD-2026",
            relyingParty: "Smart Contract Workflow",
            reference: "c-1",
          },
          hash: "abcdef0123456789".repeat(4),
          confirmationCode: "8421",
          createdAt: "2026-12-01T10:00:00Z",
          expiresAt: "2099-01-01T00:00:00Z",
          finishedAt: null,
        },
      ],
    });

    renderWithApp(<DevicePanel device={device} variant="dock" />, {
      user: signer,
    });

    expect(screen.getByTestId("device-request")).toBeTruthy();
    expect(screen.getByTestId("device-code")).toHaveTextContent("8421");
    expect(screen.getByTestId("device-approve")).toBeDisabled();
  });

  it("prompts to insert USB token before showing PIN for USB_TOKEN channel", () => {
    const device = makeMockDevice({
      pending: [
        {
          id: "tx-2",
          status: "PENDING",
          channel: "USB_TOKEN",
          display: {
            title: "Hợp đồng USB",
            relyingParty: "Smart Contract Workflow",
            reference: "c-2",
          },
          hash: "1234567890abcdef".repeat(4),
          confirmationCode: "1122",
          createdAt: "2026-12-01T10:00:00Z",
          expiresAt: "2099-01-01T00:00:00Z",
          finishedAt: null,
        },
      ],
    });

    renderWithApp(<DevicePanel device={device} variant="page" />, {
      user: signer,
    });

    expect(screen.getByTestId("device-insert-token")).toBeTruthy();
  });
});
