import { describe, expect, it } from "vitest";
import {
  addVnd,
  compareVnd,
  formatVnd,
  millionToVnd,
  multiplyVndByPercent,
  multiplyVndByRate,
  parseVnd,
  subtractVnd,
} from "@scw/contracts";
import {
  formatDecimalString,
  formatMoney,
  formatMoneyFromMillion,
  formatMonth,
  sumDecimalStrings,
} from "./format";

describe("money strings", () => {
  it("groups digits without going through a float", () => {
    expect(formatDecimalString("365785.87")).toBe("365.785,87");
    // Beyond Number precision the digits must survive unchanged.
    expect(formatDecimalString("12345678901234567890.12")).toBe(
      "12.345.678.901.234.567.890,12",
    );
    expect(formatDecimalString("-0.10")).toBe("-0,10");
    expect(formatDecimalString("n/a")).toBe("n/a");
  });

  it("adds in hundredths exactly", () => {
    // 0.1 + 0.2 is the classic float trap.
    expect(sumDecimalStrings(["0.10", "0.20"])).toBe("0.30");
    expect(sumDecimalStrings(["1290.00", "0.1", "-5.05"])).toBe("1285.05");
    expect(sumDecimalStrings([])).toBe("0.00");
  });

  it("parses, compares, adds, and multiplies whole VND amounts using BigInt", () => {
    expect(parseVnd("0")).toBe(0n);
    expect(parseVnd("1000000000")).toBe(1_000_000_000n);
    expect(parseVnd("999999999999999999999999")).toBe(
      999_999_999_999_999_999_999_999n,
    );
    expect(() => parseVnd("100.5")).toThrow();
    expect(() => parseVnd("-10")).toThrow();
    expect(() => parseVnd("0100")).toThrow();

    expect(compareVnd("9007199254740993", "9007199254740992")).toBe(1);
    expect(addVnd("1000000000", "250000000")).toBe("1250000000");
    expect(subtractVnd("1000000000", "250000000")).toBe("750000000");
    expect(multiplyVndByRate("5", "0.5", "half-up")).toBe("3");
    expect(multiplyVndByRate("5", "0.5", "floor")).toBe("2");
    expect(multiplyVndByRate("5", "0.5", "half-even")).toBe("2");
    expect(multiplyVndByPercent("1000000000", "33.33")).toBe("333300000");
    expect(millionToVnd("1000.00")).toBe("1000000000");
  });

  it("formats whole VND amounts by context and locale", () => {
    expect(formatVnd("1000000000", { context: "full", locale: "vi" })).toBe(
      "1.000.000.000 ₫",
    );
    expect(formatVnd("1000000000", { context: "full", locale: "en" })).toBe(
      "1,000,000,000 ₫",
    );
    expect(formatVnd("1000000000", { context: "compact", locale: "vi" })).toBe(
      "1 tỷ",
    );
    expect(formatVnd("1000000000", { context: "million", locale: "vi" })).toBe(
      "1.000 triệu",
    );
    expect(formatMoney("1000000000", "full")).toBe("1.000.000.000 ₫");
    expect(formatMoneyFromMillion("1000.00", "compact")).toBe("1 tỷ");
  });

  it("writes months for labels and axes", () => {
    expect(formatMonth("2026-08")).toBe("08/2026");
    expect(formatMonth("2026-08", true)).toBe("08/26");
  });
});
