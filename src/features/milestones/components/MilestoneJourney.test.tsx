import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Milestone } from "../api";
import { JourneyUnavailable } from "./JourneyUnavailable";
import { MilestoneJourney } from "./MilestoneJourney";
import { MockPaymentPanel } from "./MockWorkflowPanels";
import sample from "../test/decision-fixture.json";
import type { Evaluation } from "../types";

const milestone: Milestone = {
  id: "MS0412",
  contractId: "CT0103",
  sequence: 2,
  name: "Giao phần cứng",
  status: "WAITING_APPROVAL",
  dueDate: "2026-10-12",
  plannedVnd: "10000000",
  pending: [
    {
      key: "EVIDENCE:INVOICE",
      kind: "EVIDENCE",
      state: "DONE",
      side: "SUPPLIER",
      subject: "INVOICE",
    },
    {
      key: "APPROVAL:FINANCE_APPROVER",
      kind: "APPROVAL",
      state: "BLOCKING",
      side: "BUYER",
      subject: "FINANCE_APPROVER",
    },
  ],
};

const stage = (name: RegExp) =>
  screen.getByText(name).closest("a, span[data-state]") as HTMLElement;

describe("milestone journey (shared with execution)", () => {
  it("keeps the links of the execution screens when no link is given", () => {
    renderWithApp(
      <MilestoneJourney milestone={milestone} current="decision" />,
    );
    expect(screen.getByTestId("milestone-journey")).toBeInTheDocument();
    expect(stage(/^Chứng từ$/)).toHaveAttribute("href", "/submissions/MS0412");
    expect(stage(/^Phê duyệt$/)).toHaveAttribute(
      "href",
      "/submissions/MS0412#approval",
    );
  });

  it("leads a stage where its own screen is when a link is given, and only that stage", () => {
    renderWithApp(
      <MilestoneJourney
        milestone={milestone}
        current="evidence"
        links={{ approval: "/approvals/CT0103/2" }}
      />,
    );
    expect(stage(/^Phê duyệt$/)).toHaveAttribute("href", "/approvals/CT0103/2");
    // The stage being viewed is not a link, as before.
    expect(stage(/^Chứng từ$/).tagName).toBe("SPAN");
  });

  it("shows what execution says about each stage", () => {
    renderWithApp(
      <MilestoneJourney milestone={milestone} current="approval" />,
    );
    const nav = screen.getByTestId("milestone-journey");
    expect(within(nav).getByText("Hoàn tất")).toBeInTheDocument();
    expect(within(nav).getByText("Đang chặn")).toBeInTheDocument();
    expect(nav.querySelector("[aria-current='page']")).toHaveTextContent(
      /Phê duyệt/,
    );
  });

  it.each([
    ["evidence", /^Chứng từ$/, /Nhà cung cấp · Phú Minh/, /12\/10\/2026/],
    ["approval", /^Phê duyệt$/, /Bên mua · Nova An/, /Tiến độ phê duyệt/],
    ["dispute", /^Tranh chấp$/, /Đối chiếu số lượng đã giao/, /Mở lúc/],
    ["decision", /^Quyết định$/, /Số tiền được chi/, /Đánh giá lúc/],
    ["payment", /^Chi trả$/, /Chờ duyệt chi/, /Phê duyệt tài chính/],
  ] as const)(
    "opens details for the %s stage on hover",
    async (key, name, text, detail) => {
      server.use(
        http.get("*/api/v1/milestones/MS0412/evidence", () => ok([])),
        http.get("*/api/v1/rule-sets", () => ok([])),
        http.get("*/api/v1/milestones/MS0412/disputes", () =>
          ok([
            {
              id: "ds-1",
              note: "Đối chiếu số lượng đã giao",
              openedAt: "2026-10-10T08:00:00Z",
              status: "OPEN",
              history: [],
            },
          ]),
        ),
      );
      renderWithApp(
        <MilestoneJourney
          milestone={{
            ...milestone,
            pending: [
              ...milestone.pending,
              {
                key: "PAYMENT",
                kind: "PAYMENT",
                state: "BLOCKING",
                side: "BUYER",
                subject: "PAYMENT",
              },
            ],
          }}
          contract={{
            id: milestone.contractId,
            code: "CT0103",
            title: "Giao hàng",
            valueVnd: "10000000",
            buyer: { name: "Nova An" },
            supplier: { name: "Phú Minh" },
          }}
          evaluation={sample as Evaluation}
        />,
        {
          user: testUser({ permissions: ["contracts:read", "disputes:read"] }),
        },
      );
      await userEvent.hover(stage(name));
      const card = within(await screen.findByTestId(`journey-details-${key}`));
      expect(await card.findByText(text)).toBeInTheDocument();
      expect(await card.findByText(detail)).toBeInTheDocument();
    },
  );

  it("opens the current step on keyboard focus and dismisses it with Escape", async () => {
    server.use(
      http.get("*/api/v1/executions/CT0103", () =>
        fail(403, "CONTRACT_ACCESS_DENIED"),
      ),
      http.get("*/api/v1/milestones/MS0412/evidence", () => ok([])),
    );
    renderWithApp(
      <MilestoneJourney milestone={milestone} current="evidence" />,
    );
    await userEvent.tab();
    expect(stage(/^Chứng từ$/)).toHaveFocus();
    expect(
      await screen.findByTestId("journey-details-evidence"),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByTestId("journey-details-evidence"),
      ).not.toBeInTheDocument(),
    );
  });
});

it("shows the simulated decision and tracks the order as it is approved and sent", async () => {
  const approved = {
    ...milestone,
    id: "demo-journey:2",
    status: "PENDING_EVALUATION",
    pending: milestone.pending.map((item) => ({ ...item, state: "DONE" })),
  };
  renderWithApp(
    <>
      <MilestoneJourney
        milestone={approved}
        current="decision"
        demo={{ decision: true, payment: true, closed: false }}
      />
      <MockPaymentPanel milestone={approved} closed={false} />
    </>,
  );
  expect(stage(/^Quyết định$/)).toHaveTextContent("Cho chi (mô phỏng)");
  expect(stage(/^Chi trả$/)).toHaveTextContent("Chờ duyệt lệnh mẫu");

  await userEvent.click(screen.getByRole("button", { name: "Duyệt lệnh mẫu" }));
  expect(stage(/^Chi trả$/)).toHaveTextContent("Chờ gửi lệnh mẫu");

  await userEvent.click(
    screen.getByRole("button", { name: "Gửi lệnh mô phỏng" }),
  );
  expect(stage(/^Chi trả$/)).toHaveTextContent("Đã gửi lệnh mẫu");
  expect(stage(/^Chi trả$/)).toHaveAttribute("data-state", "done");
  await userEvent.click(
    screen.getByRole("button", { name: "Chạy lại lệnh mẫu" }),
  );
});

describe("milestone journey without execution data", () => {
  it("keeps all five stages and says there is no data, with no link and no state", () => {
    renderWithApp(<JourneyUnavailable current="approval" />);
    const nav = screen.getByTestId("milestone-journey-unavailable");
    expect(within(nav).getAllByRole("listitem")).toHaveLength(5);
    expect(within(nav).getAllByText("Chưa có dữ liệu")).toHaveLength(5);
    expect(within(nav).queryByRole("link")).not.toBeInTheDocument();
    for (const word of ["Hoàn tất", "Đang chặn", "Đang chờ"])
      expect(within(nav).queryByText(word)).not.toBeInTheDocument();
    expect(nav.querySelector("[aria-current='page']")).toHaveTextContent(
      /Phê duyệt/,
    );
  });
});
