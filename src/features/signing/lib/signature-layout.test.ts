import { describe, expect, it } from "vitest";
import {
  analyzeLayout,
  buildDefaultSlots,
  fit,
  mergeSlots,
  pageHeightOf,
  splitSlots,
  toMm,
} from "./signature-layout";
import {
  formatCountdown,
  formatMonthYear,
  isCertificateExpired,
  spaceCode,
} from "./helpers";
import { methodKind } from "./methods";
import { toneClass } from "./tone";
import type { SigningConfig, SignStepView } from "../types";

const steps: SignStepView[] = [
  {
    stepNo: 1,
    party: "BUYER",
    signerUserId: "u-1",
    signerName: "Nguyễn Văn An",
    signerTitle: "Giám đốc",
    signerRole: null,
    organizationId: "B010",
    organizationName: "Nova An",
    isFinal: false,
    status: "CURRENT",
    signedAt: null,
    method: null,
  },
  {
    stepNo: 2,
    party: "SUPPLIER",
    signerUserId: "u-2",
    signerName: "Trần Minh",
    signerTitle: "Phó giám đốc",
    signerRole: null,
    organizationId: "S015",
    organizationName: "Phú Minh",
    isFinal: true,
    status: "WAITING",
    signedAt: null,
    method: null,
  },
];

const config: SigningConfig = {
  contractCode: "HD-001",
  title: "Hợp đồng",
  supplierName: "Phú Minh",
  valueMillion: "1000",
  fileName: "HD-001.pdf",
  pageCount: 2,
  digitalSignatureRequired: true,
  origin: "APP",
  steps,
  slots: {},
  previewPages: [
    {
      pageNo: 1,
      heading: "ARTICLE_13",
      textLineCount: 10,
      hasSignatureBlock: false,
      blocks: [],
      blockedZones: [],
    },
    {
      pageNo: 2,
      heading: "ARTICLE_14",
      textLineCount: 6,
      hasSignatureBlock: true,
      blocks: [],
      blockedZones: [{ x: 20, y: 20, w: 120, h: 60 }],
    },
  ],
};

describe("signing lib helpers", () => {
  it("computes valid default slots and splits/merges slots cleanly", () => {
    const slots = buildDefaultSlots(steps, 2);
    const { boxes, looks } = splitSlots(slots);
    const result = analyzeLayout(config, boxes, looks, true);

    expect(result.canContinue).toBe(true);
    expect(result.problems).toEqual([]);
    expect(mergeSlots(steps, boxes, looks)[1]?.page).toBe(2);
  });

  it("flags overlapping slots and content coverage", () => {
    const boxes = {
      1: { page: 2, x: 30, y: 30, w: 150, h: 70 },
      2: { page: 2, x: 40, y: 40, w: 150, h: 70 },
    };
    const looks = { 1: "NAME_AND_TIME" as const, 2: "WITH_TITLE" as const };
    const result = analyzeLayout(config, boxes, looks, true);

    expect(result.canContinue).toBe(false);
    expect(result.problems).toContain("NO_OVERLAP");
    expect(result.problems).toContain("NO_CONTENT_COVERED");
  });

  it("clamps boxes into page bounds and converts units", () => {
    expect(fit({ page: 1, x: -50, y: 900, w: 20, h: 500 }, 620)).toEqual({
      page: 1,
      x: 0,
      y: 420,
      w: 80,
      h: 200,
    });
    expect(pageHeightOf(config.previewPages, 99)).toBe(620);
    expect(toMm(260)).toBe(105);
  });

  it("formats dates, countdowns, codes, methods and tones", () => {
    expect(formatMonthYear(3, 2028)).toBe("03/2028");
    expect(formatCountdown(90_000)).toBe("01:30");
    expect(spaceCode("4821")).toBe("4 8 2 1");
    expect(isCertificateExpired(1, 2020, new Date("2026-01-01"))).toBe(true);
    expect(methodKind("USB_TOKEN")).toBe("USB");
    expect(methodKind("IMAGE")).toBe("IMAGE");
    expect(methodKind("VNPT_SMARTCA")).toBe("REMOTE");
    expect(toneClass(1)).not.toBe(toneClass(2));
  });
});
