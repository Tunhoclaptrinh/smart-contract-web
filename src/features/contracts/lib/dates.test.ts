import { describe, expect, it } from "vitest";
import { formatDay } from "./dates";

describe("formatDay", () => {
  it("shows the calendar date as written, whatever the time zone", () => {
    expect(formatDay("2026-12-01")).toBe("01/12/2026");
    expect(formatDay("2027-06-30")).toBe("30/06/2027");
  });

  it("leaves anything else as it is", () => {
    expect(formatDay("")).toBe("");
    expect(formatDay("30/06/2027")).toBe("30/06/2027");
  });
});
