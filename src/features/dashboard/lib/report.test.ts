import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import type { OverviewView as DashboardView } from "./overview";
import { reportRows } from "./report";

// Keys stand in for labels: the test checks structure and exact amounts, not wording.
const t = ((key: string) => key) as unknown as TFunction;

const view = {
  contractCount: 2,
  milestones: {
    total: 5,
    paid: 1,
    payable: 2,
    held: 1,
    rejected: 0,
    overdue: 1,
    dueSoon: 2,
  },
  amounts: {
    plannedVnd: "12345678901234100000",
    paidVnd: "100000",
    payableVnd: "200000",
    penaltyVnd: "2220000",
    heldVnd: "7776000000",
    rejectedVnd: "0",
  },
  byMonth: [
    {
      month: "2026-11",
      amounts: {
        RELEASE: "1100000",
        PENALTY: "0",
        HOLD: "5000000",
        REJECT: "0",
      },
      paidVnd: "100000",
    },
  ],
  holdReasons: [
    {
      reason: "MISSING_REQUIRED_EVIDENCE",
      milestones: 3,
      amountVnd: "5020",
    },
  ],
  byStatus: { PENDING_CONDITIONS: 2 },
  byDecision: { RELEASE: 3, HOLD: 1 },
  attention: [
    {
      contractId: "CT0019",
      sequence: 3,
      kind: "OPEN_DISPUTE",
      amountVnd: "591000000",
      dueDate: null,
    },
  ],
  contracts: [{ contractId: "CT0102", title: "Training", heldVnd: "3200" }],
} as unknown as DashboardView;

describe("reportRows", () => {
  const rows = reportRows(view, t, t);

  it("keeps every amount as the exact string from the API", () => {
    const planned = rows.find((r) => r.item === "report.items.planned");
    expect(planned?.value).toBe("12345678901234100000");
    expect(rows.find((r) => r.item === "money.parts.paid")?.value).toBe(
      "100000",
    );
    expect(
      rows.every(
        (r) => typeof r.value !== "number" || Number.isInteger(r.value),
      ),
    ).toBe(true);
  });

  it("covers every part of the overview", () => {
    const sections = new Set(rows.map((r) => r.section));
    expect([...sections]).toEqual([
      "report.sections.totals",
      "report.sections.months",
      "report.sections.reasons",
      "report.sections.status",
      "report.sections.decisions",
      "report.sections.attention",
      "report.sections.contracts",
    ]);
    // Four decisions and the paid amount for the one month.
    expect(
      rows.filter((r) => r.section === "report.sections.months"),
    ).toHaveLength(5);
    expect(
      rows.find(
        (r) =>
          r.section === "report.sections.decisions" &&
          r.item === "decision.REJECT",
      )?.value,
    ).toBeNull();
  });
});
