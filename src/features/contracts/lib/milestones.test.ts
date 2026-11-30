import { describe, expect, it } from "vitest";
import type { Milestone } from "../types";
import {
  isSplitComplete,
  milestoneProblems,
  splitTotal,
  toMilestoneInputs,
} from "./milestones";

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
    expect(isSplitComplete(rows)).toBe(true);
  });

  it("is incomplete below or above 100", () => {
    expect(isSplitComplete([milestone(1, "60"), milestone(2, "30")])).toBe(
      false,
    );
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

describe("milestoneProblems", () => {
  it("puts each problem on its row and field, list problems apart", () => {
    expect(
      milestoneProblems([
        { field: "milestones", code: "PAYMENT_SPLIT_INVALID" },
        { field: "milestones.1.dueDate", code: "MILESTONE_DATES_INVALID" },
        { field: "milestones.1.dueDate", code: "INVALID_DATE" },
        { field: "milestones.0", code: "EXECUTOR_MISSING" },
        { field: "title", code: "REQUIRED" },
      ]),
    ).toEqual({
      [-1]: { row: "PAYMENT_SPLIT_INVALID" },
      0: { row: "EXECUTOR_MISSING" },
      1: { dueDate: "MILESTONE_DATES_INVALID" },
    });
  });
});
