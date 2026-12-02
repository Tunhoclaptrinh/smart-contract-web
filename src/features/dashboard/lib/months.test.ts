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
