import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import * as executionApi from "../api";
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
  contractId: "CT0103",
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
  beforeEach(() =>
    server.use(
      http.get("*/api/v1/contracts/CT0103", () =>
        fail(404, "CONTRACT_NOT_FOUND"),
      ),
    ),
  );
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

    expect((await screen.findAllByText("Chờ phê duyệt"))[0]).toBeVisible();
    expect(screen.getByText(/Phê duyệt tài chính/)).toBeVisible();
  });
  it("shows the empty milestone state", async () => {
    server.use(
      http.get("*/api/v1/executions/CT0103", () =>
        ok({ contract, milestones: [] }),
      ),
    );
    openDetail();
    expect(
      await screen.findByText(
        "Hợp đồng chưa có mốc. Mốc được tạo khi khoá điều khoản số hoá.",
      ),
    ).toBeVisible();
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
    expect(
      await screen.findByRole("tab", { name: "Đến lượt tôi (1)" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: contract.title })).toHaveAttribute(
      "href",
      executionPath(contract.id),
    );
  });
  it("links a pending exception decision to the milestone's exception panel", async () => {
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok(
          page({
            ...task,
            kind: "DECIDE_EXCEPTION",
            sequence: 2,
            conditions: [],
          }),
        ),
      ),
    );
    renderWithApp(<TaskInboxPage />, { user: buyer });
    expect(await screen.findByRole("link", { name: "Mốc 2" })).toHaveAttribute(
      "href",
      "/contracts/CT0103/milestones/2/decision#exceptions",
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
  it("filters the inbox by the selected CodeCash group tab", async () => {
    server.use(
      http.get("*/api/v1/tasks", () =>
        ok(
          page(task, {
            ...task,
            id: "task-upcoming",
            group: "UPCOMING",
            contractTitle: "Công việc sắp đến",
          }),
        ),
      ),
    );
    renderWithApp(<TaskInboxPage />, { user: buyer });
    expect(
      await screen.findByRole("link", { name: contract.title }),
    ).toBeVisible();
    expect(screen.queryByText("Công việc sắp đến")).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("tab", { name: /Sắp tới lượt tôi/ }),
    );
    expect(
      await screen.findByRole("link", { name: "Công việc sắp đến" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: contract.title }),
    ).not.toBeInTheDocument();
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

describe("milestone evidence workspace", () => {
  const supplier = testUser({
    role: "SUPPLIER",
    permissions: ["contracts:read", "evidence:submit"],
  });
  const proof = {
    key: "EVIDENCE:SERVICE_COMPLETED",
    kind: "EVIDENCE",
    state: "BLOCKING",
    side: "SUPPLIER",
    subject: "SERVICE_COMPLETED",
  };
  const action = {
    ...milestone,
    contractId: contract.id,
    pending: [...milestone.pending, proof],
  };
  const endpoint = "*/api/v1/milestones/MS0412/evidence";
  const show = (user = supplier) =>
    renderWithApp(
      <Routes>
        <Route
          path="/submissions/:milestoneId"
          element={<MilestoneActionPage />}
        />
      </Routes>,
      { path: milestoneActionPath(action.id), user },
    );
  const loadMilestone = () =>
    server.use(
      http.get("*/api/v1/milestones/MS0412", () => ok(action)),
      http.get(endpoint, () => ok([])),
    );

  it("selects only pending evidence for the requested side", () => {
    expect(evidenceOptions(action, "SUPPLIER")).toEqual(["SERVICE_COMPLETED"]);
    expect(evidenceOptions(action, "BUYER")).toEqual([]);
  });

  it("uploads the original PDF and submits the Signing receipt to Execution", async () => {
    loadMilestone();
    let input: unknown;
    // The browser sends FormData. jsdom does not serialize its File objects through fetch.
    const upload = vi
      .spyOn(executionApi, "uploadEvidenceDocument")
      .mockResolvedValue({
        id: "DOC1",
        name: "bien-ban.pdf",
        sha256: "aa".repeat(32),
        mediaType: "application/pdf",
      });
    server.use(
      http.post(endpoint, async ({ request }) => {
        input = await request.json();
        return ok({ id: "EV1" }, { status: 201 });
      }),
    );
    const file = new File(["%PDF-1.7"], "bien-ban.pdf", {
      type: "application/pdf",
    });
    show();
    await userEvent.upload(
      await screen.findByLabelText("Chọn hoặc kéo thả tệp chứng từ"),
      file,
    );
    await userEvent.click(screen.getByRole("button", { name: "Nộp chứng từ" }));
    expect(
      await screen.findByText(/Hệ thống đang kiểm tra tính toàn vẹn/),
    ).toBeVisible();
    expect(upload).toHaveBeenCalledWith(action.id, "SERVICE_COMPLETED", file);
    expect(input).toEqual({
      eventType: "SERVICE_COMPLETED",
      documentId: "DOC1",
      fileName: "bien-ban.pdf",
      sha256: "aa".repeat(32),
      mediaType: "application/pdf",
    });
    upload.mockRestore();
  });

  it("shows information about recorded evidence", async () => {
    loadMilestone();
    server.use(
      http.get(endpoint, () =>
        ok([
          {
            id: "EV1",
            eventType: "SERVICE_COMPLETED",
            fileName: "bien-ban.pdf",
            sha256: "a".repeat(64),
            submittedAt: "2026-12-01T01:00:00Z",
            verificationStatus: "UNVERIFIED",
          },
        ]),
      ),
    );
    show();
    expect(await screen.findByText("bien-ban.pdf")).toBeVisible();
    expect(screen.getByText("Chưa xác minh")).toBeVisible();
  });

  it("shows a readable error when the finance approver's write is blocked", async () => {
    loadMilestone();
    server.use(
      http.post("*/api/v1/milestones/MS0412/approvals", () =>
        fail(409, "MILESTONE_NOT_READY"),
      ),
    );
    show(
      testUser({
        role: "FINANCE_APPROVER",
        permissions: ["contracts:read", "approvals:vote"],
      }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Phê duyệt" }),
    );
    expect(
      await screen.findByText("Mốc chưa đến lượt phê duyệt."),
    ).toBeVisible();
  });

  it("hides evidence submission and approval for a read-only member", async () => {
    loadMilestone();
    show(testUser({ permissions: ["contracts:read"] }));
    expect(
      await screen.findByText(
        "Bạn không có chứng từ đang chờ nộp cho mốc này.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByLabelText("Chọn hoặc kéo thả tệp chứng từ"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Phê duyệt" }),
    ).not.toBeInTheDocument();
  });
});
