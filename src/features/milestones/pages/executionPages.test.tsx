import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import {
  blockingConditions,
  executionPath,
  milestoneActionPath,
  shouldVirtualizeMilestoneTable,
} from "../api";
import ContractDetailPage from "./ContractDetailPage";
import ExecutionsPage from "./ExecutionsPage";
import MilestoneActionPage, { evidenceOptions } from "./MilestoneActionPage";
import TaskInboxPage from "./TaskInboxPage";

const buyer = testUser({ permissions: ["contracts:read", "tasks:read"] });
const contract = {
  id: "CT0103",
  code: "CT0103",
  title: "Thiết bị mạng",
  valueVnd: "10000000",
  buyer: { name: "Nova An" },
  supplier: { name: "Phú Minh" },
};
const pending = {
  key: "APPROVAL:FINANCE_APPROVER",
  kind: "APPROVAL",
  state: "BLOCKING",
  side: "BUYER",
  subject: "FINANCE_APPROVER",
};
const milestone = {
  id: "MS0412",
  name: "Giao phần cứng",
  sequence: 2,
  dueDate: "2026-10-12",
  status: "WAITING_APPROVAL",
  plannedVnd: "10000000",
  pending: [pending],
};
const task = {
  id: "APPROVE_PAYMENT:MS0412",
  kind: "APPROVE_PAYMENT",
  group: "MINE",
  contractId: "CT0103",
  contractTitle: "Thiết bị mạng",
  milestoneId: "MS0412",
  sequence: 2,
  dueDate: null,
};
const page = <T,>(...items: T[]) => ({
  items,
  limit: 20,
  total: items.length,
  page: 1,
});

const openDetail = () =>
  renderWithApp(
    <Routes>
      <Route
        path="/execution/contracts/:contractId"
        element={<ContractDetailPage />}
      />
    </Routes>,
    { path: executionPath(contract.id), user: buyer },
  );

describe("execution list", () => {
  it("encodes the contract ID for navigation", () => {
    expect(executionPath("CT/2026 1")).toBe(
      "/execution/contracts/CT%2F2026%201",
    );
  });
  it("shows the contract as a link, using the gateway result", async () => {
    server.use(http.get("*/api/v1/executions", () => ok(page(contract))));
    renderWithApp(<ExecutionsPage />, { user: buyer });
    expect(
      await screen.findByRole("link", { name: contract.title }),
    ).toHaveAttribute("href", executionPath(contract.id));
  });
  it("sends the submitted search to execution", async () => {
    server.use(
      http.get("*/api/v1/executions", ({ request }) =>
        ok(
          new URL(request.url).searchParams.get("search")
            ? page(contract)
            : page(),
        ),
      ),
    );
    renderWithApp(<ExecutionsPage />, { user: buyer });
    const input = screen.getByRole("searchbox", { name: "Tìm hợp đồng" });
    await userEvent.type(input, "phu minh{enter}");
    expect(await screen.findByText(contract.title)).toBeVisible();
  });
  it("shows a retry when the server refuses the list", async () => {
    server.use(
      http.get("*/api/v1/executions", () => fail(403, "PERMISSION_DENIED")),
    );
    renderWithApp(<ExecutionsPage />, { user: buyer });
    expect(
      await screen.findByRole("button", { name: "Thử lại" }),
    ).toBeVisible();
  });
  it("requires contracts read permission", () => {
    renderWithApp(<ExecutionsPage />);
    expect(screen.getByTestId("forbidden")).toBeVisible();
  });
});

describe("contract execution detail", () => {
  it("extracts blocking conditions and uses virtualization at 200 rows", () => {
    expect(
      blockingConditions([pending, { ...pending, state: "DONE" }]),
    ).toEqual([pending]);
    expect(shouldVirtualizeMilestoneTable(199)).toBe(false);
    expect(shouldVirtualizeMilestoneTable(200)).toBe(true);
  });
  it("shows milestone status and the responsible condition", async () => {
    server.use(
      http.get("*/api/v1/executions/CT0103", () =>
        ok({ contract, milestones: [milestone] }),
      ),
    );
    openDetail();

    expect(await screen.findByText("Chờ phê duyệt")).toBeVisible();
    expect(screen.getByText("Phê duyệt tài chính")).toBeVisible();
  });
  it("shows the empty milestone state", async () => {
    server.use(
      http.get("*/api/v1/executions/CT0103", () =>
        ok({ contract, milestones: [] }),
      ),
    );
    openDetail();
    expect(await screen.findByText("Chưa có mốc")).toBeVisible();
  });
  it("uses the not-found display when execution returns a 404", async () => {
    server.use(
      http.get("*/api/v1/executions/CT0103", () =>
        fail(404, "CONTRACT_NOT_FOUND"),
      ),
    );
    openDetail();
    expect(await screen.findByText("Không có gì để hiển thị.")).toBeVisible();
  });
  it("navigates back to the contract list from the breadcrumb", async () => {
    server.use(
      http.get("*/api/v1/executions/CT0103", () =>
        ok({ contract, milestones: [] }),
      ),
    );
    renderWithApp(
      <Routes>
        <Route
          path="/execution/contracts/:contractId"
          element={<ContractDetailPage />}
        />
        <Route
          path="/execution/contracts"
          element={<div>Contract list destination</div>}
        />
      </Routes>,
      { path: executionPath(contract.id), user: buyer },
    );
    await userEvent.click(
      screen.getByRole("link", { name: "Hợp đồng đang thực hiện" }),
    );
    expect(await screen.findByText("Contract list destination")).toBeVisible();
  });
});

describe("execution task inbox", () => {
  it("builds the same URL from a task's contract ID", () => {
    expect(executionPath(task.contractId)).toBe("/execution/contracts/CT0103");
  });
  it("shows the task's group and links to the right contract", async () => {
    server.use(http.get("*/api/v1/tasks", () => ok(page(task))));
    renderWithApp(<TaskInboxPage />, { user: buyer });
    expect(await screen.findByText("Đến lượt tôi")).toBeVisible();
    expect(screen.getByRole("link", { name: contract.title })).toHaveAttribute(
      "href",
      executionPath(contract.id),
    );
  });
  it("opens the contract from a task", async () => {
    server.use(http.get("*/api/v1/tasks", () => ok(page(task))));
    renderWithApp(
      <Routes>
        <Route path="/tasks" element={<TaskInboxPage />} />
        <Route
          path="/execution/contracts/:contractId"
          element={<div>Task contract destination</div>}
        />
      </Routes>,
      { path: "/tasks", user: buyer },
    );
    await userEvent.click(
      await screen.findByRole("link", { name: contract.title }),
    );
    expect(await screen.findByText("Task contract destination")).toBeVisible();
  });
  it("shows an empty inbox when there are no tasks", async () => {
    server.use(http.get("*/api/v1/tasks", () => ok(page())));
    renderWithApp(<TaskInboxPage />, { user: buyer });
    expect(await screen.findByText("Không có việc cần làm")).toBeVisible();
  });
  it("shows a retry when the server rejects the request", async () => {
    server.use(
      http.get("*/api/v1/tasks", () => fail(403, "PERMISSION_DENIED")),
    );
    renderWithApp(<TaskInboxPage />, { user: buyer });
    expect(
      await screen.findByRole("button", { name: "Thử lại" }),
    ).toBeVisible();
  });
});

describe("milestone action workspace", () => {
  const actionMilestone = {
    id: "MS0412",
    contractId: "CT0103",
    sequence: 2,
    name: "Giao phần cứng",
    status: "WAITING_APPROVAL",
    dueDate: "2026-10-12",
    plannedVnd: "10000000",
    pending: [
      pending,
      {
        key: "EVIDENCE:INVOICE",
        kind: "EVIDENCE",
        state: "BLOCKING",
        side: "SUPPLIER",
        subject: "INVOICE",
      },
    ],
  };
  const actionUser = testUser({
    permissions: ["contracts:read", "evidence:submit", "approvals:vote"],
  });
  const openWorkspace = () =>
    renderWithApp(
      <Routes>
        <Route
          path="/submissions/:milestoneId"
          element={<MilestoneActionPage />}
        />
      </Routes>,
      { path: milestoneActionPath(actionMilestone.id), user: actionUser },
    );

  it("builds a milestone action URL and extracts evidence types", () => {
    expect(milestoneActionPath("MS 41/2")).toBe("/submissions/MS%2041%2F2");
    expect(evidenceOptions(actionMilestone)).toEqual(["INVOICE"]);
  });

  it("loads the milestone and shows blocking conditions", async () => {
    server.use(
      http.get("*/api/v1/milestones/MS0412", () => ok(actionMilestone)),
    );
    openWorkspace();
    expect(await screen.findByText(/Giao phần cứng/)).toBeVisible();
    expect(screen.getByText("Phê duyệt tài chính")).toBeVisible();
  });

  it("submits evidence through the execution API", async () => {
    let submitted = false;
    server.use(
      http.get("*/api/v1/milestones/MS0412", () => ok(actionMilestone)),
      http.post("*/api/v1/milestones/MS0412/evidence", async ({ request }) => {
        submitted = Boolean(await request.json());
        return ok({
          id: "EV1",
          milestoneId: "MS0412",
          status: "WAITING_APPROVAL",
          mock: true,
        });
      }),
    );
    openWorkspace();
    await screen.findByText(/Giao phần cứng/);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Ký hiệu hóa đơn" }),
      "1/001",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Số hóa đơn" }),
      "000123",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Tiền trước thuế (₫)" }),
      "9000000",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Thuế VAT (₫)" }),
      "1000000",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Tên tệp" }),
      "invoice.pdf",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Mã băm SHA-256" }),
      "a".repeat(64),
    );
    await userEvent.click(screen.getByRole("button", { name: "Nộp chứng từ" }));
    await waitFor(() => expect(submitted).toBe(true));
  });

  it("selects the remaining invoice after submitting the service proof", async () => {
    let proofState = "BLOCKING";
    let submitted: unknown;
    server.use(
      http.get("*/api/v1/milestones/MS0412", () =>
        ok({
          ...actionMilestone,
          pending: [
            {
              key: "EVIDENCE:SERVICE_COMPLETED",
              kind: "EVIDENCE",
              state: proofState,
              side: "SUPPLIER",
              subject: "SERVICE_COMPLETED",
            },
            ...actionMilestone.pending,
          ],
        }),
      ),
      http.post("*/api/v1/milestones/MS0412/evidence", async ({ request }) => {
        submitted = await request.json();
        proofState = "DONE";
        return ok({ id: "EV1", milestoneId: "MS0412" }, { status: 201 });
      }),
    );
    openWorkspace();
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Tên tệp" }),
      "bien-ban.pdf",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Mã băm SHA-256" }),
      "a".repeat(64),
    );
    await userEvent.click(screen.getByRole("button", { name: "Nộp chứng từ" }));
    expect(
      await screen.findByRole("textbox", { name: "Ký hiệu hóa đơn" }),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Tên tệp" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "Mã băm SHA-256" })).toHaveValue(
      "",
    );
    expect(await screen.findByText("Đã ghi chứng từ")).toBeVisible();
    expect(submitted).toEqual({
      eventType: "SERVICE_COMPLETED",
      fileName: "bien-ban.pdf",
      sha256: "a".repeat(64),
    });
  });

  it("shows the business error when invoice amount mismatches", async () => {
    let mismatchCalled = false;
    server.use(
      http.get("*/api/v1/milestones/MS0412", () => ok(actionMilestone)),
      http.post("*/api/v1/milestones/MS0412/evidence", () => {
        mismatchCalled = true;
        return fail(422, "INVOICE_AMOUNT_MISMATCH");
      }),
    );
    openWorkspace();
    await screen.findByText(/Giao phần cứng/);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Ký hiệu hóa đơn" }),
      "1/001",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Số hóa đơn" }),
      "000123",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Tiền trước thuế (₫)" }),
      "9000000",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Thuế VAT (₫)" }),
      "1000000",
    );
    const amount = screen.getByRole("textbox", { name: "Tổng tiền (₫)" });
    await userEvent.clear(amount);
    await userEvent.type(amount, "999");
    await userEvent.type(
      screen.getByRole("textbox", { name: "Tên tệp" }),
      "invoice.pdf",
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Mã băm SHA-256" }),
      "b".repeat(64),
    );
    await userEvent.click(screen.getByRole("button", { name: "Nộp chứng từ" }));
    expect(
      await screen.findByText("Tổng tiền hóa đơn phải bằng giá trị của mốc."),
    ).toBeVisible();
    expect(mismatchCalled).toBe(true);
  });

  it("approves and opens a dispute from the action workspace", async () => {
    let approveCalled = false;
    let disputeCalled = false;
    server.use(
      http.get("*/api/v1/milestones/MS0412", () => ok(actionMilestone)),
      http.post("*/api/v1/milestones/MS0412/approvals", () => {
        approveCalled = true;
        return ok({
          id: "AP1",
          milestoneId: "MS0412",
          status: "WAITING_APPROVAL",
          mock: true,
        });
      }),
      http.post("*/api/v1/milestones/MS0412/disputes", () => {
        disputeCalled = true;
        return ok({
          id: "DP1",
          milestoneId: "MS0412",
          status: "ON_HOLD",
          mock: true,
        });
      }),
    );
    openWorkspace();
    await screen.findByText(/Giao phần cứng/);
    await userEvent.click(screen.getByRole("button", { name: "Phê duyệt" }));
    await waitFor(() => expect(approveCalled).toBe(true));
    await userEvent.type(
      screen.getByRole("textbox", { name: "Ghi chú" }),
      "Cần rà lại hồ sơ",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Mở tranh chấp" }),
    );
    await waitFor(() => expect(disputeCalled).toBe(true));
  });
});
