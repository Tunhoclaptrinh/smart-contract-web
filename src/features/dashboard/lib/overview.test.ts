import { describe, expect, it } from "vitest";
import { summarize } from "../api";
import { overviewFixture, contract, milestone } from "../test/fixtures";
import { overviewOf } from "./overview";

describe("restored dashboard projection", () => {
  it("keeps canonical amounts and does not invent financial decisions or payments", () => {
    const view = overviewOf(overviewFixture());
    expect(view.amounts.plannedVnd).toBe("9007199254740993");
    expect(view.amounts.paidVnd).toBeNull();
    expect(view.byDecision).toBeNull();
    expect(view.holdReasons).toBeNull();
    expect(view.attention).toEqual([
      {
        contractId: "c-1",
        sequence: 1,
        kind: "OVERDUE",
        dueDate: "2026-11-01",
        amountVnd: "9007199254740993",
      },
    ]);
    expect(view.contracts[0]).toMatchObject({
      heldVnd: null,
      paidVnd: null,
      payableVnd: null,
      held: null,
      openDisputes: null,
      overdue: 1,
      nextDue: null,
      milestones: 1,
    });
  });
  it("has no contracts or calendar facts without execution access", () => {
    const view = overviewOf({ ...overviewFixture(), execution: null });
    expect(view.contractCount).toBe(0);
    expect(view.contracts).toEqual([]);
    expect(view.attentionCount).toBe(0);
    expect(view.dueItems).toEqual([]);
    expect(view.milestones.total).toBe(0);
  });
  it("counts lifecycle states and upcoming dates without guessing missing states", () => {
    const source = overviewFixture();
    const future = { ...milestone, dueDate: "2026-12-20" };
    const records = [
      contract,
      { ...contract, id: "c-2", lifecycle: "CLOSED" as const },
      { ...contract, id: "c-3", lifecycle: undefined },
      { ...contract, id: "c-4" },
    ];
    source.execution = {
      ...summarize(records, [future], source.today),
      records,
      milestoneRecords: [future],
      capped: true,
    };
    const view = overviewOf(source);
    expect(view.byStatus).toEqual({ ACTIVE: 2, CLOSED: 1, UNKNOWN: 1 });
    expect(view.contracts[0].nextDue).toBe("2026-12-20");
    expect(view.contracts[1].milestones).toBe(0);
    expect(view.attention).toEqual([]);
  });
});
