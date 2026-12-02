import { describe, expect, it } from "vitest";
import type { Execution, Milestone } from "@/features/milestones/api";
import { chartShare, chartTickVnd, summarize } from "./api";

const execution: Execution = {
  id: "c-1",
  code: "HD-001",
  title: "Contract",
  valueVnd: "9007199254740993",
  buyer: { name: "Buyer" },
  supplier: { name: "Supplier" },
};
const item: Milestone = {
  id: "m-1",
  contractId: "c-1",
  sequence: 1,
  name: "First milestone",
  status: "PENDING",
  dueDate: "2026-11-29",
  plannedVnd: "9007199254740993",
  pending: [],
};

describe("dashboard summaries", () => {
  it("keeps exact VND totals and groups scheduled amounts by due month", () => {
    const result = summarize(
      [execution, { ...execution, id: "c-2", valueVnd: "2" }],
      [
        item,
        {
          ...item,
          id: "m-2",
          sequence: 2,
          dueDate: "2026-11-30",
          plannedVnd: "2",
          status: "PAID",
        },
        { ...item, id: "m-3", sequence: 3, dueDate: null, plannedVnd: "1" },
      ],
      "2026-12-01",
    );

    expect(result.contractValue).toBe("9007199254740995");
    expect(result.byMonth).toEqual([
      { month: "2026-11", amountVnd: "9007199254740995" },
    ]);
    expect(result.milestoneCount).toBe(3);
    expect(result.overdue).toBe(1);
    expect(result.dueItems.map(({ state }) => state)).toEqual([
      "OVERDUE",
      "COMPLETED",
    ]);
  });

  it("converts only the chart ratio to a number", () => {
    expect(chartShare("9007199254740993", "18014398509481986")).toBe(500_000);
    expect(chartShare("0", "0")).toBe(0);
    expect(chartTickVnd(500_000, "18014398509481986")).toBe("9007199254740993");
  });
});
