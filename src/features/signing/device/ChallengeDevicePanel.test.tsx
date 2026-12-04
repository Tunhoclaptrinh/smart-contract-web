import { beforeEach, describe, expect, it } from "vitest";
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
async function enterCode(code: string) {
  const input = await screen.findByLabelText("Nhập mã xác nhận bốn chữ số");
  await waitFor(() => expect(input).toBeEnabled());
  await userEvent.type(input, code);
}

describe("contract signing challenges", () => {
  it("shows the backend challenge and requires four digits", async () => {
    mount();
    await waitFor(() =>
      expect(screen.getByTestId("device-code")).toHaveTextContent("4821"),
    );
    expect(screen.getByRole("button", { name: "Xác nhận mã" })).toBeDisabled();
    await enterCode("4821");
    expect(screen.getByRole("button", { name: "Xác nhận mã" })).toBeEnabled();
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
    expect(screen.queryByLabelText("Nhập mã xác nhận bốn chữ số")).toBeNull();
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
    await enterCode("8392");
    await userEvent.click(screen.getByRole("button", { name: "Xác nhận mã" }));
    expect(await screen.findByText(/Đã duyệt yêu cầu/)).toBeInTheDocument();
  });
  it("does not allow approving another account's step", async () => {
    mount("someone-else");
    await userEvent.type(
      await screen.findByLabelText("Nhập mã xác nhận bốn chữ số"),
      "4821",
    );
    expect(screen.getByRole("button", { name: "Xác nhận mã" })).toBeDisabled();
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
  });
});
