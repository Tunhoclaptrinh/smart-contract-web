import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithApp, testUser } from "@/test/render";
import { fail, http, ok, server } from "@/test/server";
import type { RuleSetVersion, StoredRule } from "../api";
import type { Contract, Milestone } from "../types";
import { MilestoneRules, rulesFor } from "./MilestoneRules";

const rule = (
  priority: number,
  decision: StoredRule["decision"],
  reason_code: string,
  extra: Partial<StoredRule> = {},
): StoredRule => ({
  rule_id: `R_GOODS_STD:DELIVERY:B${priority}`,
  priority: String(priority),
  active: "TRUE",
  decision,
  reason_code,
  condition_expression: "TRUE",
  penalty_amount_formula: "0",
  payable_amount_formula: "0",
  ...extra,
});

const RULE_SET: RuleSetVersion = {
  id: "R_GOODS_STD",
  version: "1.0.0",
  status: "PUBLISHED",
  scopes: {
    "R_GOODS_STD:DELIVERY": {
      rules: [
        rule(70, "RELEASE", "ALL_CONDITIONS_MET", {
          payable_amount_formula: "planned_payment_vnd_mn",
        }),
        rule(10, "HOLD", "OPEN_DISPUTE"),
        rule(60, "PENALTY", "LATE_COMPLETION", {
          penalty_amount_formula: "MIN(days_late * rate, cap)",
        }),
        rule(20, "REJECT", "REJECTION_PRESENT", { active: "FALSE" }),
      ],
    },
  },
};

const milestone = (overrides: Partial<Milestone> = {}): Milestone => ({
  sequence: 2,
  type: "DELIVERY",
  name: "Giao hàng",
  paymentPercent: "40.00",
  plannedVnd: "400000000",
  dueDate: "2027-03-28",
  latePenalty: true,
  approval: "CONTRACT",
  source: "WORKFLOW",
  ...overrides,
});

const contract = {
  id: "B010-2026-0001",
  ruleSetId: "R_GOODS_STD",
  ruleSetVersion: "1.0.0",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
} as Contract;

const reader = testUser({ permissions: ["contracts:read", "engine:read"] });

function renderRules(
  user = reader,
  m: Milestone = milestone(),
  c: Contract = contract,
) {
  return renderWithApp(<MilestoneRules contract={c} milestone={m} />, {
    user,
  });
}

describe("rulesFor", () => {
  it("keeps a milestone type's active rules in the order the engine tries them", () => {
    expect(
      rulesFor(RULE_SET.scopes, "R_GOODS_STD", "DELIVERY").map(
        (r) => r.reason_code,
      ),
    ).toEqual(["OPEN_DISPUTE", "LATE_COMPLETION", "ALL_CONDITIONS_MET"]);
    expect(rulesFor(RULE_SET.scopes, "R_GOODS_STD", "WARRANTY")).toEqual([]);
  });
});

describe("MilestoneRules", () => {
  it("shows a milestone's rules in order once opened, the amounts in words", async () => {
    server.use(http.get("*/api/v1/rule-sets", () => ok([RULE_SET])));
    renderRules();
    const toggle = await screen.findByRole("button", { name: "Xem 3 luật" });
    expect(screen.queryByTestId("milestone-rule")).toBeNull();
    await userEvent.setup().click(toggle);
    const rows = screen.getAllByTestId("milestone-rule");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Đang có tranh chấp chưa đóng"),
      expect.stringContaining(
        "Trừ 0.10%/ngày trễ sau 5 ngày ân hạn, tối đa 8.00% giá trị mốc",
      ),
      expect.stringContaining("Đủ mọi điều kiện"),
    ]);
    expect(rows[0]).toHaveTextContent("Tạm giữ");
    expect(rows[2]).toHaveTextContent(/Chi\s*400\.000\.000/);
  });

  it("says a milestone without late penalty is not fined", async () => {
    server.use(http.get("*/api/v1/rule-sets", () => ok([RULE_SET])));
    renderRules(reader, milestone({ latePenalty: false }));
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Xem 3 luật" }));
    expect(screen.getAllByTestId("milestone-rule")[1]).toHaveTextContent(
      "Mốc này không tính phạt chậm",
    );
  });

  it("shows nothing, and asks nothing, to a role that may not read rule sets", async () => {
    let asked = false;
    server.use(
      http.get("*/api/v1/rule-sets", () => {
        asked = true;
        return ok([RULE_SET]);
      }),
    );
    const { container } = renderRules(
      testUser({ role: "SUPPLIER", permissions: ["contracts:read"] }),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
    expect(asked).toBe(false);
  });

  it("says the rules could not be read when decision fails", async () => {
    server.use(
      http.get("*/api/v1/rule-sets", () => fail(503, "SERVICE_UNAVAILABLE")),
    );
    renderRules();
    const toggle = await screen.findByTestId("milestone-rules-toggle");
    await userEvent.setup().click(toggle);
    await waitFor(() =>
      expect(screen.getByTestId("milestone-rules-hidden")).toHaveTextContent(
        "Chưa đọc được nội dung bộ luật",
      ),
    );
  });
});
