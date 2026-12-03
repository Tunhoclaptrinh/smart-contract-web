import { App } from "antd";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { ExceptionWorkspace } from "../api";
import { ExceptionPanel } from "./ExceptionPanel";
import "../i18n";

const path = "*/api/v1/milestones/m-live/exceptions";
const candidate = {
  id: "event-real",
  eventType: "DELIVERY",
  documentId: "BIEN-BAN-MAU",
};
const proposal = {
  id: "x-1",
  eventId: candidate.id,
  reason: "Sai thẩm quyền",
  proposedBy: { userId: "u-owner", name: "Nguyễn Văn An" },
  proposedAt: "2026-12-03T10:00:00Z",
  status: "PROPOSED" as const,
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
};

const show = (controller = false) =>
  renderWithApp(
    <App>
      <ExceptionPanel milestoneId="m-live" />
    </App>,
    {
      user: testUser(
        controller
          ? {
              id: "u-controller",
              role: "ADMIN_AUDITOR",
              permissions: ["exceptions:read", "exceptions:decide"],
            }
          : { permissions: ["exceptions:read", "exceptions:propose"] },
      ),
    },
  );

async function propose() {
  const select = await screen.findByRole("combobox", {
    name: "Chọn chứng từ sai thẩm quyền",
  });
  await userEvent.click(select);
  await userEvent.click(await screen.findByText(/BIEN-BAN-MAU/));
  await userEvent.type(screen.getByRole("textbox"), "Sai thẩm quyền");
  await userEvent.click(
    screen.getByRole("button", { name: "Đề xuất vô hiệu" }),
  );
}

describe("execution exception workspace", () => {
  it("proposes a candidate and displays the pending request after refreshing", async () => {
    let workspace: ExceptionWorkspace = {
      candidates: [candidate],
      requests: [],
      canPropose: true,
      canDecide: false,
    };
    let body: unknown;
    server.use(
      http.get(path, () => ok(workspace)),
      http.post(path, async ({ request }) => {
        body = await request.json();
        workspace = { ...workspace, candidates: [], requests: [proposal] };
        return ok({ id: proposal.id });
      }),
    );
    show();
    await propose();
    expect(
      await screen.findByText("Chờ kiểm soát viên của doanh nghiệp kiểm tra."),
    ).toBeVisible();
    expect(body).toEqual({ eventId: candidate.id, reason: proposal.reason });
    expect(
      screen.queryByRole("button", { name: "Duyệt vô hiệu" }),
    ).not.toBeInTheDocument();
  });

  it("retains the entered proposal on conflict", async () => {
    server.use(
      http.get(path, () =>
        ok({
          candidates: [candidate],
          requests: [],
          canPropose: true,
          canDecide: false,
        }),
      ),
      http.post(path, () => fail(409, "EXCEPTION_ALREADY_OPEN")),
    );
    show();
    await propose();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Đề xuất vô hiệu" }),
      ).toBeEnabled(),
    );
    expect(screen.getByRole("textbox")).toHaveValue(proposal.reason);
  });

  it("lets the controller decide and displays the updated record", async () => {
    let request = { ...proposal } as ExceptionWorkspace["requests"][number];
    let body: unknown;
    server.use(
      http.get(path, () =>
        ok({
          candidates: [],
          requests: [request],
          canPropose: false,
          canDecide: true,
        }),
      ),
      http.post(
        "*/api/v1/exceptions/x-1/decision",
        async ({ request: mutation }) => {
          body = await mutation.json();
          request = { ...request, status: "APPROVED" };
          return ok({ id: request.id });
        },
      ),
    );
    show(true);
    await userEvent.click(
      await screen.findByRole("button", { name: "Duyệt vô hiệu" }),
    );
    expect(await screen.findByText("Đã duyệt")).toBeVisible();
    expect(body).toEqual({ approve: true });
    expect(
      screen.queryByRole("button", { name: "Đề xuất vô hiệu" }),
    ).not.toBeInTheDocument();
  });
});
