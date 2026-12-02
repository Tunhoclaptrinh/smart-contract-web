import { describe, expect, it } from "vitest";
import { fillMonths } from "./months";

const month = (key: string, amountVnd = "0") => ({ month: key, amountVnd });

describe("fillMonths", () => {
  it("leaves zero or one month alone", () => {
    expect(fillMonths([])).toEqual([]);
    expect(fillMonths([month("2026-05")])).toHaveLength(1);
  });

  it("adds empty months between the first and the last, across a year end", () => {
    const filled = fillMonths([
      month("2026-11", "10000000"),
      month("2027-02", "5000000"),
    ]);
    expect(filled.map((m) => m.month)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(filled[1].amountVnd).toBe("0");
    expect(filled[3].amountVnd).toBe("5000000");
  });
});

import type { OverviewView as DashboardView } from "./overview";
import { fillDecisionMonths } from "./months";

const decisionMonth = (key: string, release = "0") => ({
  month: key,
  amounts: { RELEASE: release, PENALTY: "0", HOLD: "0", REJECT: "0" },
  paidVnd: "0",
});

describe("fillDecisionMonths", () => {
  it("leaves zero or one month alone", () => {
    expect(fillDecisionMonths([])).toEqual([]);
    expect(fillDecisionMonths([decisionMonth("2026-05")])).toHaveLength(1);
  });

  it("adds empty months between the first and the last, across a year end", () => {
    const filled = fillDecisionMonths([
      decisionMonth("2026-11", "10000000"),
      decisionMonth("2027-02", "5000000"),
    ] as DashboardView["byMonth"]);
    expect(filled.map((m) => m.month)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
    ]);
    expect(filled[1].amounts.RELEASE).toBe("0");
    expect(filled[3].amounts.RELEASE).toBe("5000000");
  });
});
