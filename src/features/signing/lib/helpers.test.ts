import { describe, expect, it } from "vitest";
import en from "../locales/en.json";
import vi from "../locales/vi.json";
import {
  capitalize,
  cx,
  dateToInputText,
  formatCountdown,
  formatList,
  formatMonthYear,
  inputTextToDate,
  isCertificateExpired,
  spaceCode,
} from "./helpers";
import { methodKind, SIGN_METHODS } from "./methods";
import { analyzeLayout, buildDefaultSlots, fit } from "./signature-layout";
import { toneClass } from "./tone";
import type { SigningConfig, SignStepView } from "../types";

function collectKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj)
    .flatMap(([k, v]) => {
      const next = prefix ? `${prefix}.${k}` : k;
      return v && typeof v === "object" && !Array.isArray(v)
        ? collectKeys(v as Record<string, unknown>, next)
        : [next];
    })
    .sort();
}

describe("signing helpers and lazy locale parity", () => {
  it("keeps identical keys between vi and en lazy signing locale bundles", () => {
    expect(collectKeys(vi)).toEqual(collectKeys(en));
  });

  it("formats expiry, countdowns, spaced confirmation codes, and class lists", () => {
    expect(formatMonthYear(4, 2027)).toBe("04/2027");
    expect(capitalize("hello")).toBe("Hello");
    expect(formatCountdown(-50)).toBe("00:00");
    expect(formatCountdown(95_000)).toBe("01:35");
    expect(spaceCode("4821")).toBe("4 8 2 1");
    expect(cx("a", false, null, undefined, "b")).toBe("a b");
    expect(isCertificateExpired(1, 2020)).toBe(true);
    expect(isCertificateExpired(12, 2099)).toBe(false);
    expect(dateToInputText(null)).toBe("");
    expect(inputTextToDate("")).toBeNull();
    expect(inputTextToDate("bad")).toBeUndefined();
    expect(formatList(["An", "Bình"])).toContain("An");
  });

  it("classifies signing methods and tone classes", () => {
    expect(SIGN_METHODS).toHaveLength(4);
    expect(methodKind("USB_TOKEN")).toBe("USB");
    expect(methodKind("IMAGE")).toBe("IMAGE");
    expect(methodKind("VNPT_SMARTCA")).toBe("REMOTE");
    expect(toneClass(1)).not.toBe(toneClass(2));
    expect(toneClass(1)).toBe(toneClass(3));
  });

  it("clamps slots inside page bounds and validates layout overlaps", () => {
    const clamped = fit({ page: 1, x: -20, y: 1000, w: 20, h: 10 }, 620);
    expect(clamped).toEqual({ page: 1, x: 0, y: 580, w: 80, h: 40 });

    const steps: SignStepView[] = [
      {
        stepNo: 1,
        party: "BUYER",
        signerUserId: "u-1",
        signerName: "An",
        signerTitle: "",
        signerRole: null,
        organizationId: "B1",
        organizationName: "Org 1",
        isFinal: false,
        status: "CURRENT",
        signedAt: null,
        method: null,
      },
      {
        stepNo: 2,
        party: "SUPPLIER",
        signerUserId: "u-2",
        signerName: "Minh",
        signerTitle: "",
        signerRole: null,
        organizationId: "S1",
        organizationName: "Org 2",
        isFinal: true,
        status: "WAITING",
        signedAt: null,
        method: null,
      },
    ];
    const slots = buildDefaultSlots(steps, 2);
    const config: SigningConfig = {
      contractCode: "HD-1",
      title: "Test",
      supplierName: "Org 2",
      valueMillion: "100",
      fileName: "test.pdf",
      pageCount: 2,
      digitalSignatureRequired: true,
      origin: "APP",
      steps,
      slots,
      previewPages: [
        {
          pageNo: 1,
          heading: "ARTICLE_13",
          textLineCount: 4,
          hasSignatureBlock: false,
          blocks: [],
          blockedZones: [],
        },
        {
          pageNo: 2,
          heading: "ARTICLE_14",
          textLineCount: 4,
          hasSignatureBlock: true,
          blocks: [],
          blockedZones: [],
        },
      ],
    };

    const okResult = analyzeLayout(
      config,
      { 1: slots[1]!, 2: slots[2]! },
      { 1: "NAME_AND_TIME", 2: "NAME_AND_TIME" },
      true,
    );
    expect(okResult.canContinue).toBe(true);
    expect(okResult.problems).toEqual([]);
  });
});
