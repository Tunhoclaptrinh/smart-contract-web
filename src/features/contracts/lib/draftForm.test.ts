import { describe, expect, it } from "vitest";
import dayjs from "dayjs";
import { ApiError } from "@scw/api-client";
import type { Contract, ContractTemplate } from "../types";
import {
  fieldProblems,
  fromContract,
  fromTemplate,
  problemOf,
  termProblems,
  toTerms,
  type TermsForm,
} from "./draftForm";

const template: ContractTemplate = {
  id: "BUYER_FIRST",
  version: 1,
  name: "Bên mua ký trước",
  signerRoles: "CONTRACT_OWNER;SUPPLIER",
  contractType: "GOODS_SUPPLY",
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  valueVnd: "1000000000",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  active: true,
};

const form = (overrides: Partial<TermsForm> = {}): TermsForm => ({
  title: "  Cung cấp máy chủ ",
  type: "GOODS_SUPPLY",
  supplierId: "S015",
  valueVnd: "1250500000",
  period: [dayjs("2026-12-01"), dayjs("2027-06-30")],
  approvalPolicy: "SINGLE_BUYER_APPROVAL",
  graceDays: 5,
  penaltyRatePct: "0.10",
  maxPenaltyPct: "8.00",
  paymentTerms: true,
  paymentTermDays: 30,
  latePaymentRatePct: "10.00",
  ...overrides,
});

describe("the terms form", () => {
  it("a new draft takes the template's terms and proposes payment terms (P2)", () => {
    const start = dayjs("2027-01-01");
    const values = fromTemplate(template, start);
    expect(values).toMatchObject({
      templateId: "BUYER_FIRST",
      type: "GOODS_SUPPLY",
      maxPenaltyPct: "8.00",
      paymentTerms: true,
      paymentTermDays: 30,
      latePaymentRatePct: "10.00",
    });
    expect(values.period?.map((d) => d.format("YYYY-MM-DD"))).toEqual([
      "2027-01-01",
      "2027-06-30",
    ]);
  });

  it("sends calendar dates and trimmed text", () => {
    expect(toTerms(form())).toMatchObject({
      title: "Cung cấp máy chủ",
      startDate: "2026-12-01",
      endDate: "2027-06-30",
      paymentTermDays: 30,
      latePaymentRatePct: "10.00",
    });
  });

  it("payment terms switched off are sent as no terms", () => {
    const terms = toTerms(form({ paymentTerms: false }));
    expect(terms.paymentTermDays).toBeNull();
    expect(terms.latePaymentRatePct).toBeNull();
  });

  it("a saved draft without payment terms opens with the switch off", () => {
    const values = fromContract({
      ...toTerms(form()),
      templateId: "BUYER_FIRST",
      paymentTermDays: null,
      latePaymentRatePct: null,
    } as unknown as Contract);
    expect(values.paymentTerms).toBe(false);
    expect(values.period[0].format("YYYY-MM-DD")).toBe("2026-12-01");
  });
});

describe("termProblems", () => {
  it("checks the shared rules before sending, the dates on the period", () => {
    expect(termProblems(form())).toEqual({});
    expect(
      termProblems(
        form({
          maxPenaltyPct: "8.01",
          period: [dayjs("2027-01-01"), dayjs("2026-01-01")],
        }),
      ),
    ).toEqual({
      maxPenaltyPct: "PENALTY_CAP_EXCEEDS_LEGAL_LIMIT",
      period: "INVALID_DATES",
    });
  });

  it("takes the value in whole VND, above zero and up to 1,000 billion", () => {
    for (const value of ["1", "1250500000", "1000000000000"])
      expect(termProblems(form({ valueVnd: value }))).toEqual({});
    for (const value of [
      "0",
      "1250.50",
      "1.250.500",
      "abc",
      "",
      "1000000000001",
    ])
      expect(termProblems(form({ valueVnd: value }))).toEqual({
        valueVnd: "INVALID_VALUE",
      });
  });

  it("asks for both payment terms or none", () => {
    expect(termProblems(form({ latePaymentRatePct: undefined }))).toEqual({
      latePaymentRatePct: "PAYMENT_TERMS_INCOMPLETE",
    });
    expect(termProblems(form({ paymentTerms: false }))).toEqual({});
  });
});

describe("fieldProblems", () => {
  it("marks each refused field once, the dates on the period", () => {
    expect(
      fieldProblems([
        { field: "endDate", code: "INVALID_DATES" },
        { field: "maxPenaltyPct", code: "PENALTY_CAP_EXCEEDS_LEGAL_LIMIT" },
        { field: "supplierId", code: "REQUIRED" },
        { field: "supplierId", code: "INVALID_STRING" },
      ]),
    ).toEqual({
      period: "INVALID_DATES",
      maxPenaltyPct: "PENALTY_CAP_EXCEEDS_LEGAL_LIMIT",
      supplierId: "REQUIRED",
    });
  });
});

describe("problemOf", () => {
  it("reads the code and the fields of an API refusal", () => {
    const error = new ApiError(400, "REQUIRED:title", "", undefined, [
      { field: "title", code: "REQUIRED" },
    ]);
    expect(problemOf(error)).toEqual({
      code: "REQUIRED",
      fields: { title: "REQUIRED" },
      issues: [{ field: "title", code: "REQUIRED" }],
    });
  });

  it("anything else is unknown, with no fields", () => {
    expect(problemOf(new TypeError("Failed to fetch"))).toEqual({
      code: "UNKNOWN",
      fields: {},
      issues: [],
    });
  });
});
