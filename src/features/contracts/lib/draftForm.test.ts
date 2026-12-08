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
  tierOf,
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
  valueVnd: "950500000",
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

describe("a supplier with no account yet", () => {
  const pendingForm = (taxCode: string, email = "") =>
    form({
      supplierId: "",
      pendingSupplier: { name: " An Phát ", taxCode, email },
    });

  it("is sent instead of the company: trimmed, an empty email left out", () => {
    const terms = toTerms(pendingForm(" 0312345678 "));
    expect(terms).not.toHaveProperty("supplierId");
    expect(terms.pendingSupplier).toEqual({
      name: "An Phát",
      taxCode: "0312345678",
    });
  });

  it("needs a 10-digit tax code (a branch adds 3) and a valid email when given", () => {
    expect(termProblems(pendingForm("12345"))).toMatchObject({
      pendingTaxCode: "INVALID_TAX_CODE",
    });
    expect(termProblems(pendingForm("0312345678-001"))).not.toHaveProperty(
      "pendingTaxCode",
    );
    expect(termProblems(pendingForm("0312345678", "abc"))).toMatchObject({
      pendingEmail: "INVALID_EMAIL",
    });
  });

  it("the service's refusal marks the field it names", () => {
    expect(
      fieldProblems([
        { field: "pendingSupplier.taxCode", code: "INVALID_MATCHES" },
        { field: "supplierId", code: "SUPPLIER_NOT_REGISTERED" },
      ]),
    ).toEqual({
      pendingTaxCode: "INVALID_MATCHES",
      supplierId: "SUPPLIER_NOT_REGISTERED",
    });
  });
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
    for (const value of ["1", "950500000", "1000000000000"])
      expect(
        termProblems(
          form({ valueVnd: value, approvalPolicy: "DUAL_APPROVAL" }),
        ),
      ).toEqual({});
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

  it("above 1 billion VND asks for two approvers", () => {
    expect(termProblems(form({ valueVnd: "1000000000" }))).toEqual({});
    for (const approvalPolicy of [
      "AUTO_IF_ALL_CONDITIONS",
      "SINGLE_BUYER_APPROVAL",
    ] as const)
      expect(
        termProblems(form({ valueVnd: "1000000001", approvalPolicy })),
      ).toEqual({ approvalPolicy: "APPROVAL_POLICY_TOO_WEAK" });
    for (const approvalPolicy of [
      "DUAL_APPROVAL",
      "FINANCE_PLUS_OWNER",
    ] as const)
      expect(
        termProblems(form({ valueVnd: "3000000000", approvalPolicy })),
      ).toEqual({});
  });

  it("reads the value's tier from the administrator's tiers", () => {
    const tiers = [
      {
        aboveVnd: "0",
        policies: [
          "AUTO_IF_ALL_CONDITIONS",
          "SINGLE_BUYER_APPROVAL",
          "DUAL_APPROVAL",
        ],
      },
      {
        aboveVnd: "200000000",
        policies: ["SINGLE_BUYER_APPROVAL", "DUAL_APPROVAL"],
      },
      { aboveVnd: "5000000000", policies: ["DUAL_APPROVAL"] },
    ] as const;
    const list = tiers.map((tier) => ({
      ...tier,
      policies: [...tier.policies],
    }));
    expect(tierOf("200000000", list)?.aboveVnd).toBe("0");
    expect(tierOf("200000001", list)?.aboveVnd).toBe("200000000");
    expect(tierOf("9000000000", list)?.aboveVnd).toBe("5000000000");
    expect(tierOf("1.000", list)).toBeUndefined();
    expect(
      termProblems(
        form({
          valueVnd: "300000000",
          approvalPolicy: "AUTO_IF_ALL_CONDITIONS",
        }),
        list,
      ),
    ).toEqual({ approvalPolicy: "APPROVAL_POLICY_TOO_WEAK" });
    expect(termProblems(form({ valueVnd: "3000000000" }), list)).toEqual({});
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
