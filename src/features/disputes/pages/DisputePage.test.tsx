import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import { disputePath } from "@/features/milestones/api";
import DisputePage from "./DisputePage";

const path = disputePath("CT1", 2);
const endpoint = "*/api/v1/milestones/MS2/disputes";
const permissions = ["contracts:read", "disputes:read"];
const dispute = {
  id: "DP1",
  note: "Thiếu điều khoản bảo hành",
  openedAt: "2026-12-01T03:00:00Z",
  status: "OPEN",
  history: [],
};
const execution = http.get("*/api/v1/executions/CT1", () =>
  ok({
    contract: { id: "CT1", code: "CT1", title: "Thiết bị", valueVnd: "1000" },
    milestones: [
      {
        id: "MS2",
        sequence: 2,
        contractId: "CT1",
        status: "ON_HOLD",
        pending: [],
        plannedVnd: "1000",
      },
    ],
  }),
);
const show = (user = testUser({ permissions })) =>
  renderWithApp(
    <Routes>
      <Route
        path="/contracts/:contractId/milestones/:no/dispute"
        element={<DisputePage />}
      />
    </Routes>,
    { path, user },
  );

describe("milestone dispute", () => {
  it("encodes the contract ID", () => {
    expect(disputePath("CT/1", 2)).toBe(
      "/contracts/CT%2F1/milestones/2/dispute",
    );
  });

  it("shows the recorded dispute but hides controls without write permissions", async () => {
    server.use(
      execution,
      http.get(endpoint, () => ok([dispute])),
    );
    show();
    expect(await screen.findByText(dispute.note)).toBeVisible();
    expect(screen.getByRole("heading", { name: "Số tiền" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Giải quyết" }),
    ).not.toBeInTheDocument();
  });

  it("opens a dispute with the note and displays the newly saved record", async () => {
    let input: unknown;
    server.use(
      execution,
      http.get(endpoint, () => ok(input ? [dispute] : [])),
      http.post(endpoint, async ({ request }) => {
        input = await request.json();
        return ok({ id: dispute.id }, { status: 201 });
      }),
    );
    show(testUser({ permissions: [...permissions, "disputes:open"] }));
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Lý do mở tranh chấp" }),
      dispute.note,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Mở tranh chấp" }),
    );
    expect(await screen.findByText(dispute.note)).toBeVisible();
    expect(input).toEqual({ note: dispute.note });
  });

  it("shows the conflict when another user resolves the dispute first", async () => {
    server.use(
      execution,
      http.get(endpoint, () => ok([dispute])),
      http.post("*/api/v1/disputes/DP1/resolution", () =>
        fail(409, "DISPUTE_NOT_OPEN"),
      ),
    );
    show(testUser({ permissions: [...permissions, "disputes:resolve"] }));
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Ghi chú" }),
      "Đã đối chiếu",
    );
    await userEvent.click(screen.getByRole("button", { name: "Giải quyết" }));
    await waitFor(() =>
      expect(
        screen.getByText("Tranh chấp này đã được giải quyết."),
      ).toBeVisible(),
    );
  });

  it("blocks a signed-in user without the dispute permission", () => {
    show(testUser({ permissions: ["contracts:read"] }));
    expect(screen.getByTestId("forbidden")).toBeVisible();
  });
});
