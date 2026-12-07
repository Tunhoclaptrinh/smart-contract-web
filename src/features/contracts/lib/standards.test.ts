import { describe, expect, it } from "vitest";
import {
  DEFAULT_TERM_STANDARDS,
  fallbackStricter,
  positionOf,
  termWarnings,
} from "./standards";

describe("standard terms (playbook)", () => {
  it("reads a percent in hundredths and days as whole days", () => {
    expect(positionOf("penaltyRatePct", "0.1")).toBe(10n);
    expect(positionOf("graceDays", 7)).toBe(700n);
    expect(positionOf("penaltyRatePct", "abc")).toBeNull();
  });

  it("flags a term between the fallback and the standard for review, beyond it as unacceptable", () => {
    const warnings = termWarnings(
      {
        penaltyRatePct: "0.08",
        maxPenaltyPct: "4.00",
        graceDays: 7,
        paymentTermDays: 30,
      },
      DEFAULT_TERM_STANDARDS,
    );
    expect(warnings.map((w) => [w.field, w.verdict])).toEqual([
      ["penaltyRatePct", "REVIEW"],
      ["maxPenaltyPct", "UNACCEPTABLE"],
      ["graceDays", "REVIEW"],
    ]);
    expect(warnings[2]).toMatchObject({
      op: "MAX",
      standard: "5",
      fallback: "10",
    });
  });

  it("skips a term the draft leaves out, and anything short is unacceptable without a fallback", () => {
    expect(
      termWarnings({ paymentTermDays: null }, DEFAULT_TERM_STANDARDS),
    ).toEqual([]);
    expect(
      termWarnings({ graceDays: 4 }, [{ field: "graceDays", standard: "3" }])[0]
        .verdict,
    ).toBe("UNACCEPTABLE");
  });

  it("knows a fallback stricter than its standard never applies", () => {
    expect(
      fallbackStricter({
        field: "penaltyRatePct",
        standard: "0.10",
        fallback: "0.20",
      }),
    ).toBe(true);
    expect(
      fallbackStricter({ field: "graceDays", standard: "3", fallback: "2" }),
    ).toBe(true);
    expect(
      fallbackStricter({ field: "graceDays", standard: "3", fallback: "7" }),
    ).toBe(false);
  });
});
