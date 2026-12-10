import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "antd";
import { Route, Routes } from "react-router-dom";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { Contract, ContractTemplate, Milestone } from "../types";
import DigitizeReviewPage from "./DigitizeReviewPage";

const DIGITIZER = ["contracts:read", "contracts:digitize"];

const milestone = (
  sequence: number,
  type: string,
  paymentPercent: string,
  plannedVnd: string,
  more: Partial<Milestone> = {},
): Milestone => ({
  sequence,
  type,
  name: type,
  paymentPercent,
  plannedVnd,
  dueDate: `2027-0${sequence}-15`,
  eventTypes: ["DELIVERY"],
  latePenalty: type === "DELIVERY",
  approval: "CONTRACT",
  source: "WORKFLOW",
  ...more,
});

const contract = (more: Partial<Contract> = {}): Contract =>
  ({
    id: "B010-2026-0001",
    code: "B010-2026-0001",
    title: "Cung cấp máy chủ",
    state: "DRAFT",
    type: "GOODS_SUPPLY",
    organizationId: "B010",
    supplierId: "S015",
    valueVnd: "1000000000",
    startDate: "2026-12-01",
    endDate: "2027-06-30",
    version: 2,
    approvalPolicy: "SINGLE_BUYER_APPROVAL",
    graceDays: 5,
    penaltyRatePct: "0.10",
    maxPenaltyPct: "8.00",
    paymentTermDays: 30,
    latePaymentRatePct: "10.00",
    ruleSetId: "R_GOODS_STD",
    ruleSetVersion: "1.0.0",
    milestones: [
      milestone(1, "SIGNING", "30.00", "300000000"),
      milestone(2, "DELIVERY", "70.00", "700000000"),
    ],
    members: [],
    signers: [],
    confirmations: [],
    ...more,
  }) as Contract;

const templates: Partial<ContractTemplate>[] = [
  {
    id: "A",
    contractType: "GOODS_SUPPLY",
    ruleSetId: "R_GOODS_STD",
    active: true,
  },
  {
    id: "B",
    contractType: "GOODS_SUPPLY",
    ruleSetId: "R_GOODS_FAST",
    active: true,
  },
  {
    id: "C",
    contractType: "SERVICES",
    ruleSetId: "R_SERVICE_STD",
    active: true,
  },
];

function serve(data: Contract) {
  server.use(
    http.get("*/api/v1/contracts/:id", () => ok(data)),
    http.get("*/api/v1/templates", () =>
      ok({ contractTemplates: templates, workflows: [] }),
    ),
  );
}

function renderPage(permissions = DIGITIZER) {
  return renderWithApp(
    <App>
      <Routes>
        <Route
          path="/contracts/:id/digitize"
          element={<DigitizeReviewPage />}
        />
        <Route
          path="/contracts/:id"
          element={<div data-testid="review-page" />}
        />
      </Routes>
    </App>,
    {
      path: "/contracts/B010-2026-0001/digitize",
      user: testUser({ permissions }),
    },
  );
}

describe("digitising milestones", () => {
  it("lists the milestones: code, value with share, approval, penalty and source", async () => {
    serve(contract());
    renderPage();
    const table = await screen.findByTestId("digitization-milestones");
    expect(table).toHaveTextContent("Bản số hóa: 2 mốc thanh toán");
    expect(table).toHaveTextContent("MS1");
    expect(table).toHaveTextContent(/700\.000\.000.*\(70\.00%\)/);
    expect(table).toHaveTextContent("Chủ hợp đồng");
    expect(table).toHaveTextContent("0.10%/ngày sau 5 ngày ân hạn, trần 8.00%");
    expect(table).toHaveTextContent("Theo quy trình mẫu");
    expect(table).toHaveTextContent("Khớp giá trị hợp đồng");
  });

  it("a row marks the clause of the sample text it comes from", async () => {
    serve(contract());
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByText("Điều khoản theo mẫu quy trình (minh họa)"),
    );
    await user.click(screen.getByText("MS2"));
    const clause = screen.getByText(/Mốc giao hàng/).closest("div")!;
    expect(clause.className).toMatch(/clauseOn/);
    expect(clause).toHaveTextContent(/700\.000\.000/);
  });

  it("edits the shares and saves them with the version shown (BR-A03)", async () => {
    serve(contract());
    let body: { version?: number; milestones?: { paymentPercent: string }[] } =
      {};
    server.use(
      http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
        body = (await request.json()) as typeof body;
        return ok(contract({ version: 3 }));
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("digitize-edit"));
    await user.clear(screen.getByTestId("edit-percent-1"));
    await user.type(screen.getByTestId("edit-percent-1"), "40.00");
    await user.clear(screen.getByTestId("edit-percent-2"));
    await user.type(screen.getByTestId("edit-percent-2"), "60.00");
    expect(screen.getByTestId("edit-total")).toHaveTextContent("100.00%");
    await user.click(screen.getByTestId("edit-save"));
    expect(
      await screen.findByText("Đã lưu bản số hoá đã chỉnh."),
    ).toBeInTheDocument();
    expect(body.version).toBe(2);
    expect(body.milestones?.map((m) => m.paymentPercent)).toEqual([
      "40.00",
      "60.00",
    ]);
  });

  it("sends a share typed with a comma as the service reads it, and a negative share blocks the save", async () => {
    serve(contract());
    let body: { milestones?: { paymentPercent: string }[] } = {};
    server.use(
      http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
        body = (await request.json()) as typeof body;
        return ok(contract({ version: 3 }));
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("digitize-edit"));
    // 110 and -10 would add up to 100: still not a split the service takes.
    await user.clear(screen.getByTestId("edit-percent-1"));
    await user.type(screen.getByTestId("edit-percent-1"), "110");
    await user.clear(screen.getByTestId("edit-percent-2"));
    await user.type(screen.getByTestId("edit-percent-2"), "-10");
    expect(screen.getByTestId("edit-save")).toBeDisabled();
    await user.clear(screen.getByTestId("edit-percent-1"));
    await user.type(screen.getByTestId("edit-percent-1"), "12,5");
    await user.clear(screen.getByTestId("edit-percent-2"));
    await user.type(screen.getByTestId("edit-percent-2"), "87.5");
    await user.click(screen.getByTestId("edit-save"));
    await screen.findByText("Đã lưu bản số hoá đã chỉnh.");
    expect(body.milestones?.map((m) => m.paymentPercent)).toEqual([
      "12.5",
      "87.5",
    ]);
  });

  it("a split off 100% cannot be saved; the service's refusal keeps the editor open", async () => {
    serve(contract());
    const sent: { milestones?: { paymentPercent: string }[] }[] = [];
    server.use(
      http.put("*/api/v1/contracts/:id/milestones", async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return fail(422, "PAYMENT_SPLIT_INVALID");
      }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByTestId("digitize-edit"));
    await user.clear(screen.getByTestId("edit-percent-1"));
    await user.type(screen.getByTestId("edit-percent-1"), "20.00");
    expect(screen.getByTestId("edit-save")).toBeDisabled();
    await user.clear(screen.getByTestId("edit-percent-1"));
    await user.type(screen.getByTestId("edit-percent-1"), "30.00");
    await user.click(screen.getByTestId("edit-save"));
    expect(
      await screen.findByText(
        "Tỷ lệ các mốc phải dương và tổng đúng 100,00% (BR-A03).",
      ),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0].milestones?.[0].paymentPercent).toBe("30.00");
    expect(screen.getByTestId("milestone-editor")).toBeInTheDocument();
    expect(screen.getByTestId("edit-save")).toBeInTheDocument();
  });

  it("changes the rule set to another of the same type; the service pins the version", async () => {
    serve(contract());
    let body: Record<string, unknown> = {};
    server.use(
      http.patch("*/api/v1/contracts/:id", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return ok(contract({ version: 3, ruleSetId: "R_GOODS_FAST" }));
      }),
    );
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByTestId("rule-set-current")).toHaveTextContent(
      "Hàng hoá tiêu chuẩn",
    );
    await user.click(screen.getByRole("combobox", { name: "Chọn bộ luật" }));
    const options = await screen.findAllByRole("option");
    const texts = options.map((o) => o.textContent ?? "");
    // Only the rule sets of goods templates are offered.
    expect(texts.join("|")).toMatch(/R_GOODS_FAST/);
    expect(texts.join("|")).not.toMatch(/R_SERVICE_STD/);
    await user.click(await screen.findByText("R_GOODS_FAST · R_GOODS_FAST"));
    await user.click(screen.getByTestId("rule-set-save"));
    await waitFor(() =>
      expect(body).toEqual({ ruleSetId: "R_GOODS_FAST", version: 2 }),
    );
  });

  it("keeps the contract rules panel; with no API yet, it cannot save", async () => {
    serve(contract());
    renderPage();
    const panel = await screen.findByTestId("contract-rules");
    expect(panel).toHaveTextContent("Hợp đồng dùng nguyên luật chung.");
    const user = userEvent.setup();
    await user.click(within(panel).getByTestId("contract-rules-edit"));
    await user.click(within(panel).getByTestId("contract-rules-add"));
    expect(within(panel).getByTestId("contract-rules-save")).toBeDisabled();
  });

  it("a contract in review is read-only: no edit, no rule set picker", async () => {
    serve(contract({ state: "IN_REVIEW" }));
    renderPage();
    await screen.findByTestId("digitization-milestones");
    expect(screen.queryByTestId("digitize-edit")).not.toBeInTheDocument();
    expect(screen.queryByTestId("rule-set-select")).not.toBeInTheDocument();
    expect(
      screen.getByText("Đã gửi rà soát: bản số hoá bị khoá."),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByTestId("digitize-confirm"));
    expect(await screen.findByTestId("review-page")).toBeInTheDocument();
  });

  it("someone who may not see the contract gets not found (BR-A01)", async () => {
    server.use(
      http.get("*/api/v1/contracts/:id", () => fail(404, "RECORD_NOT_FOUND")),
    );
    renderPage();
    expect(
      await screen.findByText(/Không tìm thấy hợp đồng/),
    ).toBeInTheDocument();
  });

  it("a user without contracts:digitize gets the forbidden page", () => {
    renderPage(["contracts:read"]);
    expect(screen.getByTestId("forbidden")).toBeInTheDocument();
    expect(
      within(document.body).queryByTestId("digitization-milestones"),
    ).toBeNull();
  });

  it("keeps the guide button; the terms review is no longer a step of the bar", async () => {
    serve(contract());
    renderPage();
    expect(
      await screen.findByTestId("digitization-milestones"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("wizard-steps")).toBeNull();
    expect(
      screen.getByRole("button", { name: /Hướng dẫn/ }),
    ).toBeInTheDocument();
  });
});
