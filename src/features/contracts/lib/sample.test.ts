import { describe, expect, it } from "vitest";
import { sampleInput, sampleMilestones, sampleSigners } from "./sample";
import type { Milestone } from "../types";

describe("sampleInput", () => {
  it("leaves out what is unfinished, so the document shows its placeholder", () => {
    expect(
      sampleInput({
        title: "  ",
        valueVnd: "01000",
        startDate: "2026-12-01",
        endDate: "",
        graceDays: 99,
        penaltyRatePct: "0,1",
        maxPenaltyPct: "abc",
        paymentTermDays: 30,
      }),
    ).toMatchObject({
      title: undefined,
      valueVnd: undefined,
      startDate: undefined,
      endDate: undefined,
      graceDays: undefined,
      penaltyRatePct: "0,1",
      maxPenaltyPct: undefined,
      paymentTermDays: 30,
    });
  });

  it("names signers in order, by id when the directory does not know them", () => {
    expect(
      sampleSigners(
        [
          { party: "BUYER", userId: "u1" },
          { party: "SUPPLIER", userId: "" },
          { party: "SUPPLIER", userId: "u9" },
        ],
        (id) => (id === "u1" ? "Nguyễn Văn A" : undefined),
      ),
    ).toEqual([
      { party: "BUYER", name: "Nguyễn Văn A" },
      { party: "SUPPLIER", name: "u9" },
    ]);
  });
});

describe("sampleMilestones", () => {
  it("numbers the rows by their place, as a row added on screen has no number yet", () => {
    const row = (sequence: number): Milestone => ({
      sequence,
      type: "OTHER",
      name: "Mốc",
      paymentPercent: "50",
      plannedVnd: "0",
      dueDate: "2027-03-15",
      eventTypes: ["ACCEPTANCE"],
      latePenalty: false,
      approval: "CONTRACT",
      evidenceNote: "",
      source: "ADDED",
    });
    expect(sampleMilestones([row(1), row(-1)]).map((m) => m.sequence)).toEqual([
      1, 2,
    ]);
  });
});
