import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp, testUser } from "@/test/render";
import { http, ok, fail, server } from "@/test/server";
import { ChallengeDevicePanel } from "./ChallengeDevicePanel";

const session = {
  id: "S1",
  contractId: "C1",
  organizationId: "B010",
  documentSha256: "a".repeat(64),
  status: "IN_PROGRESS",
  steps: [
    { stepNo: 1, signerUserId: "u-owner", signerName: "An", status: "CURRENT" },
  ],
};
beforeEach(() =>
  server.use(
    http.get("*/api/v1/signing-sessions/:id", () => ok(session)),
    http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
      ok({
        status: "PENDING",
        code: "4821",
        expiresAt: "2099-01-01T00:00:00Z",
      }),
    ),
  ),
);
const mount = (id = "u-owner") =>
  renderWithApp(<ChallengeDevicePanel sessionId="S1" stepNo={1} />, {
    user: testUser({ id, permissions: ["signing:sign"] }),
  });
function codeInputs(group: HTMLElement) {
  return Array.from(group.querySelectorAll("input"));
}

async function enterCode(
  code: string,
  name: string | RegExp = "Nhập mã xác nhận bốn chữ số",
) {
  const group = await screen.findByRole("group", { name });
  const [input] = codeInputs(group);
  await waitFor(() => expect(input).toBeEnabled());
  const user = userEvent.setup();
  await user.click(input);
  await user.keyboard(code);
}

describe("contract signing challenges", () => {
  it("shows four cells, rejects letters and moves to the next cell after a digit", async () => {
    mount();
    await waitFor(() =>
      expect(screen.getByTestId("device-code")).toHaveTextContent("4821"),
    );
    const cells = codeInputs(
      screen.getByRole("group", { name: "Nhập mã xác nhận bốn chữ số" }),
    );
    const confirm = screen.getByRole("button", { name: "Xác nhận mã" });
    expect(cells).toHaveLength(4);
    expect(confirm).toBeDisabled();
    const user = userEvent.setup();
    await user.click(cells[0]);
    await user.keyboard("x4");
    expect(cells[0]).toHaveValue("4");
    expect(cells[1]).toHaveFocus();
    await user.keyboard("82");
    expect(confirm).toBeDisabled();
    await user.keyboard("1");
    expect(cells.map((cell) => cell.value)).toEqual(["4", "8", "2", "1"]);
    expect(confirm).toBeEnabled();
  });
  it("does not claim the signature is complete merely because the code was approved", async () => {
    let approved = false;
    server.use(
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        ok({
          status: approved ? "APPROVED" : "PENDING",
          method: "VNPT_SMARTCA",
          confirmationMode: "APP_APPROVAL",
          transactionId: "tx-smartca",
        }),
      ),
      http.post(
        "*/api/v1/signing-sessions/:id/steps/:step/challenge",
        async ({ request }) => {
          expect(await request.json()).toEqual({
            decision: "APPROVE",
            transactionId: "tx-smartca",
          });
          approved = true;
          return ok({ status: "APPROVED" });
        },
      ),
    );
    mount();
    const approve = await screen.findByRole("button", {
      name: "Duyệt yêu cầu ký",
    });
    const fingerprint = await screen.findByText(
      "Dấu vân tay của tệp (SHA-256)",
    );
    const details = fingerprint.closest("details");
    expect(details).not.toHaveAttribute("open");
    await userEvent.click(fingerprint);
    expect(details).toHaveAttribute("open");
    expect(screen.getByTestId("tracking-code")).toHaveTextContent(
      session.documentSha256,
    );
    expect(
      screen.queryByRole("group", { name: "Nhập mã xác nhận bốn chữ số" }),
    ).toBeNull();
    await waitFor(() => expect(approve).toBeEnabled());
    await userEvent.click(approve);
    expect(
      await screen.findByText(
        "Đã duyệt yêu cầu. Đang chờ hệ thống hoàn tất chữ ký.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("device-result")).not.toBeInTheDocument();
  });
  it("puts the MySign code in the simulated inbox and submits it for the same transaction", async () => {
    let confirmed = false;
    server.use(
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        ok({
          status: confirmed ? "APPROVED" : "PENDING",
          method: "VIETTEL_MYSIGN",
          confirmationMode: "MESSAGE_OTP",
          transactionId: "tx-mysign",
          code: "8392",
        }),
      ),
      http.post(
        "*/api/v1/signing-sessions/:id/steps/:step/challenge",
        async ({ request }) => {
          expect(await request.json()).toEqual({
            code: "8392",
            decision: "APPROVE",
            transactionId: "tx-mysign",
          });
          confirmed = true;
          return ok({ status: "APPROVED" });
        },
      ),
    );
    mount();
    await userEvent.click(
      await screen.findByText("Mở hộp tin nhắn MySign mô phỏng"),
    );
    expect(screen.getByTestId("device-code")).toHaveTextContent("8392");
    const cells = codeInputs(
      screen.getByRole("group", { name: "Nhập mã xác nhận bốn chữ số" }),
    );
    const user = userEvent.setup();
    await user.click(cells[0]);
    await user.paste("8392");
    expect(cells.map((cell) => cell.value)).toEqual(["8", "3", "9", "2"]);
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận mã" }));
    expect(await screen.findByText(/Đã duyệt yêu cầu/)).toBeInTheDocument();
  });
  it("does not allow approving another account's step", async () => {
    const challenge = vi.fn(() => ok({ status: "PENDING", code: "4821" }));
    server.use(
      http.get(
        "*/api/v1/signing-sessions/:id/steps/:step/challenge",
        challenge,
      ),
    );
    mount("someone-else");
    expect(
      await screen.findByText(/Yêu cầu này dành cho người ký khác/),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("device-confirm-code")).not.toBeInTheDocument();
    expect(challenge).not.toHaveBeenCalled();
  });

  it("requires the virtual USB token and sends the PIN for the named transaction", async () => {
    const approved = vi.fn();
    server.use(
      http.get("*/api/v1/signing-sessions/:id", () =>
        ok(
          approved.mock.calls.length
            ? {
                ...session,
                steps: [{ ...session.steps[0], status: "SIGNED" }],
              }
            : session,
        ),
      ),
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        ok({
          status: approved.mock.calls.length ? "APPROVED" : "PENDING",
          method: "USB_TOKEN",
          confirmationMode: "TOKEN_PIN",
          transactionId: "usb-1",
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
    mount();
    const cells = codeInputs(
      await screen.findByRole("group", { name: /PIN.*USB/i }),
    );
    expect(cells).toHaveLength(4);
    expect(cells[0]).toBeDisabled();
    expect(cells[0]).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByTestId("device-insert-token"));
    await enterCode("1234", /PIN.*USB/i);
    await userEvent.click(screen.getByTestId("device-confirm-code"));
    await waitFor(() =>
      expect(approved).toHaveBeenCalledWith({
        transactionId: "usb-1",
        code: "1234",
        decision: "APPROVE",
      }),
    );
    expect(await screen.findByTestId("device-result")).toHaveTextContent(
      "Đã ký số thành công",
    );
  });
  it("explains an expired challenge and keeps approval disabled", async () => {
    server.use(
      http.get("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        ok({
          status: "EXPIRED",
          code: "4821",
          expiresAt: "2020-01-01T00:00:00Z",
        }),
      ),
    );
    mount();
    expect(
      await screen.findByText(/Yêu cầu đã hết hạn. Quay lại màn ký/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Xác nhận mã" })).toBeDisabled();
  });
  it("shows the backend's invalid-code error in Vietnamese", async () => {
    server.use(
      http.post("*/api/v1/signing-sessions/:id/steps/:step/challenge", () =>
        fail(400, "DEVICE_CODE_INVALID"),
      ),
    );
    mount();
    await enterCode("1111");
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận mã" }));
    expect(
      await screen.findByText("Mã xác nhận thiết bị không đúng."),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("device-result")).not.toBeInTheDocument();
  });
});
