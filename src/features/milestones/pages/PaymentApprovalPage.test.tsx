import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import {
  contract,
  execution,
  executionDown,
  open,
  openList,
  openMilestone,
  order,
  page,
  milestone,
} from "./paymentTestKit";

/** Every call that could change a payment order: none may happen from a locked control. */
function watchWrites() {
  const writes: string[] = [];
  server.use(
    http.post("*/api/v1/payment-orders", () => {
      writes.push("POST");
      return ok(order, { status: 201 });
    }),
    http.patch("*/api/v1/payment-orders/*", () => {
      writes.push("PATCH");
      return ok(order);
    }),
  );
  return writes;
}

it("lets the contract owner review evidence and act without access to payment orders", async () => {
  execution([
    {
      ...milestone.pending[0],
      subject: "CONTRACT_OWNER",
      key: "APPROVAL:CONTRACT_OWNER",
    },
  ]);
  let request: unknown;
  let payments = 0;
  server.use(
    http.get("*/api/v1/payment-orders", () => {
      payments++;
      return ok(page());
    }),
    http.get("*/api/v1/milestones/MS0412/evidence", () =>
      ok([
        {
          id: "EV-1",
          eventType: "DELIVERY",
          fileName: "Giao hàng.pdf",
          sha256: "a".repeat(64),
          submittedAt: "2026-10-10T00:00:00Z",
          verificationStatus: "UNVERIFIED",
        },
      ]),
    ),
    http.post(
      "*/api/v1/milestones/MS0412/approval-info-requests",
      async ({ request: body }) => {
        request = await body.json();
        return ok({ id: "INFO-1" }, { status: 201 });
      },
    ),
  );
  openMilestone(
    testUser({
      permissions: ["contracts:read", "approvals:read", "approvals:vote"],
    }),
  );
  expect(await screen.findByText("Giao hàng.pdf")).toBeVisible();
  expect(screen.getByRole("link", { name: "Việc cần làm" })).toHaveAttribute(
    "href",
    "/tasks",
  );
  expect(screen.getByTestId("approve-payment")).toBeEnabled();
  expect(screen.getByTestId("vote-request-info")).toBeDisabled();
  await userEvent.type(screen.getByRole("textbox"), "Cần biên bản bổ sung");
  await userEvent.click(screen.getByTestId("vote-request-info"));
  await waitFor(() =>
    expect(request).toEqual({ note: "Cần biên bản bổ sung" }),
  );
  expect(payments).toBe(0);
  expect(screen.queryByTestId("create-payment-order")).not.toBeInTheDocument();
});

it("shows the amounts from the owner's dry-run approval before any vote is submitted", async () => {
  execution();
  const writes = watchWrites();
  server.use(
    http.get("*/api/v1/executions/CT0103", () =>
      ok({
        contract: { ...contract, binding: { sealedAt: "2026-10-01" } },
        milestones: [
          {
            ...milestone,
            pending: [
              {
                key: "APPROVAL:CONTRACT_OWNER",
                kind: "APPROVAL",
                state: "BLOCKING",
                side: "BUYER",
                subject: "CONTRACT_OWNER",
              },
            ],
          },
        ],
      }),
    ),
    http.get("*/api/v1/milestones/MS0412/approval-preview", () =>
      ok({
        decision: "PENALTY",
        reasonCode: "LATE_PENALTY",
        persisted: false,
        amounts: {
          plannedVnd: "10000000",
          penaltyVnd: "500000",
          payableVnd: "9500000",
        },
      }),
    ),
  );
  openMilestone(
    testUser({
      role: "CONTRACT_OWNER",
      permissions: ["contracts:read", "approvals:read", "approvals:vote"],
    }),
  );
  expect(await screen.findByText("Xem trước nếu bạn phê duyệt")).toBeVisible();
  expect(screen.getByLabelText(/^500\.000/)).toBeInTheDocument();
  expect(screen.getByLabelText(/9\.500\.000/)).toBeInTheDocument();
  expect(writes).toEqual([]);
});

describe("payment approval: the list of orders", () => {
  it("shows each order with its amount in full VND and a link to the order by its own id", async () => {
    server.use(http.get("*/api/v1/payment-orders", () => ok(page(order))));
    openList();
    const list = await screen.findByTestId("payment-order-list");
    expect(within(list).getByText("MS0412")).toBeInTheDocument();
    // Whole VND, never million: the exact figure is in the accessible label.
    expect(within(list).getByLabelText(/9\.500\.000/)).toBeInTheDocument();
    expect(within(list).getByRole("link")).toHaveAttribute(
      "href",
      `/approvals?order=${order.id}`,
    );
  });

  it("says plainly that execution and decision are not connected when the API answers 503", async () => {
    server.use(
      http.get("*/api/v1/payment-orders", () =>
        fail(503, "UPSTREAM_UNAVAILABLE"),
      ),
    );
    openList();
    const alert = await screen.findByTestId("payment-load-error");
    expect(alert).toHaveTextContent(/chưa nối/i);
    expect(alert).not.toHaveTextContent("UPSTREAM_UNAVAILABLE");
    expect(screen.queryByTestId("payment-order-list")).not.toBeInTheDocument();
  });

  it("shows an empty state, not a loading screen, when there is no order", async () => {
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openList();
    expect(await screen.findByText(/Chưa có lệnh chi nào/)).toBeInTheDocument();
  });
});

describe("payment approval: one order by its id", () => {
  it("reads GET /payment-orders/{id}, not the list, and shows amount, decision and digest", async () => {
    let listed = 0;
    let read = "";
    server.use(
      http.get("*/api/v1/payment-orders", () => {
        listed += 1;
        return ok(page());
      }),
      http.get("*/api/v1/payment-orders/:id", ({ params }) => {
        read = String(params.id);
        return ok(order);
      }),
      http.get("*/api/v1/contract-files/*/view", () =>
        fail(404, "RECORD_NOT_FOUND"),
      ),
    );
    open(`/approvals?order=${order.id}`);
    const panel = await screen.findByTestId("payment-instruction");
    expect(read).toBe(order.id);
    expect(listed).toBe(0);
    expect(within(panel).getByTestId("instruction-total")).toHaveTextContent(
      /9\.500\.000/,
    );
    expect(panel).toHaveTextContent(/chưa gửi sang ngân hàng/);
  });

  it("shows a translated message when the order does not exist", async () => {
    server.use(
      http.get("*/api/v1/payment-orders/:id", () =>
        fail(404, "RECORD_NOT_FOUND"),
      ),
    );
    open("/approvals?order=missing");
    const alert = await screen.findByTestId("payment-load-error");
    expect(alert).toHaveTextContent(/Không tìm thấy lệnh chi/);
    expect(alert).not.toHaveTextContent("RECORD_NOT_FOUND");
  });
});

describe("payment approval: one milestone", () => {
  it("keeps the CodeCash blocks in order: result, order, evidence, roles, vote, create", async () => {
    execution();
    server.use(http.get("*/api/v1/payment-orders", () => ok(page(order))));
    openMilestone();
    const panel = await screen.findByTestId("payment-instruction");
    expect(within(panel).getByTestId("instruction-total")).toHaveTextContent(
      /9\.500\.000/,
    );
    expect(within(panel).getByTestId("retry-payment-delivery")).toBeDisabled();
    // Due date and late-payment interest keep their rows and say they are not supported.
    expect(panel).toHaveTextContent(/Hạn thanh toán/);
    expect(panel).toHaveTextContent(/Lãi chậm trả/);
    expect(panel).toHaveTextContent(/Chưa hỗ trợ/);
    expect(screen.getByTestId("milestone-journey")).toBeInTheDocument();
    expect(screen.getByTestId("vote-locked")).toBeInTheDocument();
    // The order exists, so no second one can be created from here.
    expect(
      screen.queryByTestId("create-payment-order"),
    ).not.toBeInTheDocument();
  });

  it("lists only missing evidence under the evidence block and names the milestone in the title", async () => {
    execution([
      {
        key: "EVIDENCE:INVOICE",
        kind: "EVIDENCE",
        state: "BLOCKING",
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
    ]);
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openMilestone();
    expect(await screen.findByText("Hoá đơn")).toBeInTheDocument();
    // An approval is not evidence: it must not appear as a missing document.
    expect(screen.queryByText("FINANCE_APPROVER")).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/Mốc 2 · Giao phần cứng/).length,
    ).toBeGreaterThan(0);
  });

  it("shows the money of the milestone and of the order in whole VND", async () => {
    execution();
    server.use(http.get("*/api/v1/payment-orders", () => ok(page(order))));
    openMilestone();
    await screen.findByTestId("payment-instruction");
    expect(screen.getAllByLabelText(/10\.000\.000/).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/9\.500\.000/).length).toBeGreaterThan(0);
    // No million unit, no raw digits for an amount.
    expect(document.body.textContent).not.toMatch(/triệu VND/);
    expect(document.body.textContent).not.toContain("9500000");
  });

  it.each([
    ["vote-reject", "Từ chối"],
    ["vote-request-info", "Yêu cầu bổ sung"],
    ["approve-payment", "Phê duyệt"],
  ])("keeps %s on screen but locked, and it calls no API", async (id) => {
    execution();
    const writes = watchWrites();
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openMilestone();
    const button = await screen.findByTestId(id);
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(writes).toEqual([]);
  });

  it("locks the creation of an order while the milestone id cannot be confirmed", async () => {
    execution();
    const writes = watchWrites();
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openMilestone();
    expect(await screen.findByTestId("create-locked")).toHaveTextContent(
      /Chưa xác định được mã mốc/,
    );
    const button = screen.getByTestId("create-payment-order");
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it("never asks payment about a milestone id it had to invent when execution is down", async () => {
    executionDown();
    const asked: string[] = [];
    server.use(
      http.get("*/api/v1/payment-orders", ({ request }) => {
        asked.push(request.url);
        return ok(page());
      }),
    );
    openMilestone();
    expect(await screen.findByTestId("create-locked")).toBeInTheDocument();
    expect(
      screen.getByText(/Chưa xác định được mã mốc tương thích với payment/),
    ).toBeInTheDocument();
    expect(asked).toEqual([]);
  });
});

describe("payment approval: the journey and the blocks of the old screen", () => {
  it("draws the journey from execution, with the approval stage pointing at this screen", async () => {
    execution();
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openMilestone();
    const nav = await screen.findByTestId("milestone-journey");
    expect(nav.querySelector("[aria-current='page']")).toHaveTextContent(
      /Phê duyệt/,
    );
    expect(screen.queryByTestId("milestone-journey-unavailable")).toBeNull();
    // The other stages keep their execution screens.
    expect(
      within(nav)
        .getByText(/^Chứng từ$/)
        .closest("a"),
    ).toHaveAttribute("href", "/submissions/MS0412");
  });

  it.each([
    [
      "execution answers",
      execution,
      /Chưa có thông tin tệp chứng từ được lưu/,
      /Phê duyệt tài chính/,
    ],
    [
      "execution is down",
      executionDown,
      /Danh sách bằng chứng của mốc chưa có API/,
      /Tiến độ phê duyệt theo vai trò chưa có API/,
    ],
  ])(
    "keeps every block of the screen when %s",
    async (_name, setup, evidenceText, progressText) => {
      setup();
      server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
      openMilestone();
      expect(await screen.findByTestId("vote-locked")).toBeInTheDocument();
      expect(screen.getByTestId("create-payment-order")).toBeInTheDocument();
      expect(screen.getByTestId("create-locked")).toBeInTheDocument();
      for (const id of ["vote-reject", "vote-request-info", "approve-payment"])
        expect(screen.getByTestId(id)).toBeDisabled();
      for (const text of [
        /Kết quả nếu bạn phê duyệt/,
        evidenceText,
        progressText,
        /Lập lệnh chi/,
      ])
        expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    },
  );

  it("shows the journey without data, not nothing, when execution is down", async () => {
    executionDown();
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openMilestone();
    const nav = await screen.findByTestId("milestone-journey-unavailable");
    expect(within(nav).getAllByText("Chưa có dữ liệu")).toHaveLength(5);
    expect(screen.queryByTestId("milestone-journey")).toBeNull();
  });

  it("calls only APIs the backend contract has: no approval, workflow or decision route", async () => {
    execution();
    const urls: string[] = [];
    const listener = ({ request }: { request: Request }) => {
      urls.push(`${request.method} ${new URL(request.url).pathname}`);
    };
    server.events.on("request:start", listener);
    server.use(http.get("*/api/v1/payment-orders", () => ok(page())));
    openMilestone();
    await screen.findByTestId("vote-locked");
    for (const id of ["vote-reject", "vote-request-info", "approve-payment"])
      await userEvent.click(screen.getByTestId(id));
    await userEvent.click(screen.getByTestId("create-payment-order"));
    server.events.removeListener("request:start", listener);
    expect(urls.filter((u) => !u.startsWith("GET "))).toEqual([]);
    expect(
      urls.filter((u) =>
        /workflow|approval|vote|decisions|evaluations|rule-sets/.test(u),
      ),
    ).toEqual([]);
  });
});

describe("payment approval: permissions", () => {
  it("shows no payment data and makes no payment call without payments:transfer", async () => {
    let called = 0;
    server.use(
      http.get("*/api/v1/payment-orders", () => {
        called += 1;
        return ok(page(order));
      }),
    );
    openList(testUser({ permissions: ["contracts:read"] }));
    await waitFor(() =>
      expect(
        screen.queryByTestId("payment-order-list"),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("MS0412")).not.toBeInTheDocument();
    expect(called).toBe(0);
  });

  it("does not show the creation control to someone without payments:transfer", async () => {
    execution();
    openMilestone(testUser({ permissions: ["contracts:read"] }));
    await waitFor(() =>
      expect(screen.queryByTestId("milestone-journey")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId("create-payment-order"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("approve-payment")).not.toBeInTheDocument();
  });

  it("shows the API's refusal as a translated message, not the raw code", async () => {
    server.use(
      http.get("*/api/v1/payment-orders", () => fail(403, "PERMISSION_DENIED")),
    );
    openList();
    const alert = await screen.findByTestId("payment-load-error");
    expect(alert).toHaveTextContent(/không có quyền/i);
    expect(alert).not.toHaveTextContent("PERMISSION_DENIED");
  });
});
