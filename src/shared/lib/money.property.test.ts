import { describe, expect, it } from "vitest";
import {
  MAX_CONTRACT_VND,
  addVnd,
  compareVnd,
  doMilestonesMatchContractVnd,
  formatVnd,
  isValidPaymentSplitPercent,
  millionToVnd,
  multiplyVndByPercent,
  multiplyVndByRate,
  parseVnd,
  splitVndByPercents,
  subtractVnd,
  sumPercentHundredths,
} from "@scw/contracts";

/** Deterministic 32-bit PRNG (Mulberry32) so property tests reproduce identically across runs. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBigIntInRange(rng: () => number, maxInclusive: bigint): bigint {
  const high = BigInt(Math.floor(rng() * 1_000_000));
  const low = BigInt(Math.floor(rng() * 1_000_000));
  return (high * 1_000_000n + low) % (maxInclusive + 1n);
}

describe("money BigInt properties (seeded PRNG)", () => {
  it("satisfies commutativity, identity, and exact inverse subtraction across 50 seeded BigInt samples", () => {
    const rng = createSeededRng(20261201);
    const maxVnd = parseVnd(MAX_CONTRACT_VND);

    for (let i = 0; i < 50; i++) {
      const a = randomBigIntInRange(rng, maxVnd);
      const b = randomBigIntInRange(rng, maxVnd);

      const ab = addVnd(a, b);
      const ba = addVnd(b, a);
      expect(ab).toBe(ba);
      expect(subtractVnd(ab, b)).toBe(a.toString());
      expect(subtractVnd(ab, a)).toBe(b.toString());
      expect(addVnd(a, "0")).toBe(a.toString());
      expect(compareVnd(ab, a)).toBe(b > 0n ? 1 : 0);
    }
  });

  it("maintains strict rounding inequalities (floor <= half-even, half-up <= ceil) across 50 seeded rates", () => {
    const rng = createSeededRng(133742);
    const maxVnd = parseVnd(MAX_CONTRACT_VND);

    for (let i = 0; i < 50; i++) {
      const amount = randomBigIntInRange(rng, maxVnd);
      const basisPoints = Math.floor(rng() * 2500);
      const rate = `${Math.floor(basisPoints / 100)}.${String(basisPoints % 100).padStart(2, "0")}`;

      const floorVal = parseVnd(multiplyVndByRate(amount, rate, "floor"));
      const ceilVal = parseVnd(multiplyVndByRate(amount, rate, "ceil"));
      const halfUp = parseVnd(multiplyVndByRate(amount, rate, "half-up"));
      const halfEven = parseVnd(multiplyVndByRate(amount, rate, "half-even"));

      expect(floorVal <= halfUp).toBe(true);
      expect(floorVal <= halfEven).toBe(true);
      expect(halfUp <= ceilVal).toBe(true);
      expect(halfEven <= ceilVal).toBe(true);
      expect(ceilVal - floorVal <= 1n).toBe(true);
    }
  });

  it("allocates milestone percentages with exact BigInt sum equality across 50 random 100.00% splits", () => {
    const rng = createSeededRng(998877);
    const maxVnd = parseVnd(MAX_CONTRACT_VND);

    for (let i = 0; i < 50; i++) {
      const contractValue = randomBigIntInRange(rng, maxVnd) + 1000n;
      const p1 = Math.floor(rng() * 3500) + 100;
      const p2 = Math.floor(rng() * 3500) + 100;
      const p3 = 10000 - p1 - p2;
      const toPct = (bp: number) =>
        `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, "0")}`;
      const percents = [toPct(p1), toPct(p2), toPct(p3)];

      expect(sumPercentHundredths(percents)).toBe(10000n);
      expect(isValidPaymentSplitPercent(percents)).toBe(true);

      const shares = splitVndByPercents(contractValue, percents);
      expect(shares).toHaveLength(3);
      expect(doMilestonesMatchContractVnd(contractValue, shares)).toBe(true);
      expect(addVnd(...shares)).toBe(contractValue.toString());
    }
  });

  it("rejects non-100.00% or non-positive splits via BigInt hundredths check", () => {
    expect(isValidPaymentSplitPercent([])).toBe(false);
    expect(isValidPaymentSplitPercent(["33.33", "33.33", "33.33"])).toBe(false);
    expect(isValidPaymentSplitPercent(["33.33", "33.33", "33.35"])).toBe(false);
    expect(isValidPaymentSplitPercent(["0", "100"])).toBe(false);
    expect(isValidPaymentSplitPercent(["33.33", "33.33", "33.34"])).toBe(true);
    expect(() => splitVndByPercents("1000000", ["50", "49.99"])).toThrow(
      "PAYMENT_SPLIT_INVALID",
    );
    expect(doMilestonesMatchContractVnd("1000", ["400", "599"])).toBe(false);
    expect(doMilestonesMatchContractVnd("1000", ["400", "600"])).toBe(true);
  });

  it("resolves banker rounding ties (half-even) vs half-up accurately on percentage multipliers", () => {
    expect(multiplyVndByPercent("15", "50", "half-even")).toBe("8");
    expect(multiplyVndByPercent("5", "50", "half-even")).toBe("2");
    expect(multiplyVndByPercent("5", "50", "half-up")).toBe("3");
    expect(multiplyVndByPercent("5", "50", "floor")).toBe("2");
    expect(multiplyVndByPercent("5", "50", "ceil")).toBe("3");
  });

  it("formats full, compact, and million contexts cleanly in vi and en for huge BigInt values", () => {
    expect(formatVnd("1000000000", { context: "full", locale: "vi" })).toBe(
      "1.000.000.000 ₫",
    );
    expect(formatVnd("1000000000", { context: "full", locale: "en" })).toBe(
      "1,000,000,000 ₫",
    );
    expect(formatVnd("1000000000", { context: "compact", locale: "vi" })).toBe(
      "1 tỷ",
    );
    expect(formatVnd("1000000000", { context: "compact", locale: "en" })).toBe(
      "1B ₫",
    );
    expect(formatVnd("1000000000", { context: "million", locale: "vi" })).toBe(
      "1.000 triệu",
    );
    expect(formatVnd("1000000000", { context: "million", locale: "en" })).toBe(
      "1,000 million",
    );
    expect(millionToVnd("1250.5")).toBe("1250500000");
  });
});
