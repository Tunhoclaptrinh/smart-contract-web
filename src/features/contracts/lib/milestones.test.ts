import { describe, expect, it } from "vitest";
import type { Milestone, MilestoneTypeRow } from "../types";
import { listProblems } from "./draftForm";
import {
  deviationOf,
  isPriced,
  newMilestone,
  splitTotal,
  toMilestoneInputs,
  UNPRICED,
} from "./milestones";

const milestone = (sequence: number, paymentPercent: string): Milestone => ({
  sequence,
  type: "DELIVERY",
  name: "Goods Delivery",
  paymentPercent,
  plannedVnd: "0",
  dueDate: "2027-03-12",
  eventTypes: ["DELIVERY"],
  latePenalty: true,
  approval: "CONTRACT",
  source: "WORKFLOW",
});

describe("milestone split", () => {
  it("adds the shares exactly", () => {
    const rows = [
      milestone(1, "33.33"),
      milestone(2, "33.33"),
      milestone(3, "33.34"),
    ];
    expect(splitTotal(rows)).toBe("100.00");
  });

  it("shows a split below or above 100 as it is", () => {
    expect(splitTotal([milestone(1, "60"), milestone(2, "30")])).toBe("90.00");
    expect(splitTotal([milestone(1, "60"), milestone(2, "50.5")])).toBe(
      "110.50",
    );
  });
});

describe("toMilestoneInputs", () => {
  it("sends only what the drafter may change", () => {
    expect(toMilestoneInputs([milestone(2, " 40.00 ")])).toEqual([
      {
        sequence: 2,
        paymentPercent: "40.00",
        dueDate: "2027-03-12",
        eventTypes: ["DELIVERY"],
        latePenalty: true,
        approval: "CONTRACT",
        evidenceNote: "",
      },
    ]);
  });
});

describe("listProblems of the milestones", () => {
  it("puts each problem on its row and field, list problems apart", () => {
    expect(
      listProblems(
        [
          { field: "milestones", code: "PAYMENT_SPLIT_INVALID" },
          { field: "milestones.1.dueDate", code: "MILESTONE_DATES_INVALID" },
          { field: "milestones.1.dueDate", code: "INVALID_DATE" },
          { field: "milestones.0", code: "EXECUTOR_MISSING" },
          { field: "title", code: "REQUIRED" },
          { field: "milestones.2.eventTypes.1", code: "INVALID_OPTION" },
        ],
        "milestones",
      ),
    ).toEqual({
      [-1]: { row: "PAYMENT_SPLIT_INVALID" },
      0: { row: "EXECUTOR_MISSING" },
      1: { dueDate: "MILESTONE_DATES_INVALID" },
      2: { eventTypes: "INVALID_OPTION" },
    });
  });
});

describe("added and removed milestones", () => {
  it("sends a row not saved yet by its type, without a sequence", () => {
    const added: Milestone = {
      ...milestone(-1, "40"),
      type: "WARRANTY",
      source: "ADDED",
    };
    const [input] = toMilestoneInputs([added]);
    expect(input).toMatchObject({ type: "WARRANTY", paymentPercent: "40" });
    expect(input).not.toHaveProperty("sequence");
  });

  it("lists what differs from the template; an added row removed again leaves no trace", () => {
    const added: Milestone = {
      ...milestone(-1, "40"),
      type: "WARRANTY",
      name: "Bảo hành",
      source: "ADDED",
    };
    const deviation = deviationOf(
      [milestone(2, "60"), added],
      [{ type: "SIGNING", name: "Ký hợp đồng" }],
      [milestone(3, "0"), { ...added, sequence: 4 }],
    );
    expect(deviation.added.map((row) => row.type)).toEqual(["WARRANTY"]);
    expect(deviation.removed.map((row) => row.type)).toEqual([
      "SIGNING",
      "DELIVERY",
    ]);
    expect(deviationOf([milestone(1, "100")])).toEqual({
      added: [],
      removed: [],
    });
  });

  it("adds a row with no amount yet: the service prices it on save", () => {
    const type: MilestoneTypeRow = {
      id: "R_GOODS_STD:WARRANTY",
      version: 1,
      ruleSetId: "R_GOODS_STD",
      type: "WARRANTY",
      name: "Bảo hành",
      description: "",
      eventTypes: ["ACCEPTANCE"],
      latePenalty: false,
      offsetDays: 30,
      active: true,
      origin: "SEED",
    };
    const row = newMilestone(type, [milestone(1, "100")]);
    expect(row.plannedVnd).toBe("");
    expect(row.plannedVnd).toBe(UNPRICED);
    expect(isPriced(row)).toBe(false);
    expect(row).toMatchObject({
      sequence: -1,
      source: "ADDED",
      dueDate: "2027-03-12",
    });
  });
});
