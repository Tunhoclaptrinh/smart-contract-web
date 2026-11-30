import { describe, expect, it } from "vitest";
import type { Milestone } from "../types";
import { listProblems } from "./draftForm";
import { splitTotal, toMilestoneInputs } from "./milestones";

const milestone = (sequence: number, paymentPercent: string): Milestone => ({
  sequence,
  type: "DELIVERY",
  name: "Goods Delivery",
  paymentPercent,
  valueMillion: "0.00",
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
