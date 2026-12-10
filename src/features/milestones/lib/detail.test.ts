import { describe, expect, it } from "vitest";
import { detailOf } from "./detail";
import { contract, milestone, terms } from "../test/fixtures";
import { daysBetween } from "./dates";
import { formatShortDateTime, lowerCase } from "./display";

describe("contract detail read projection", () => {
  it("keeps signed party names, whole VND and the pinned rule set", () => {
    const view = detailOf({ contract, milestones: [milestone] }, terms);
    expect(view.ruleSetId).toBe("R_SERVICE_STD");
    expect(view.totals.valueVnd).toBe("9007199254740993");
    expect(view.contract.buyer.name).toBe("Nova An");
    expect(view.contract.supplier.name).toBe("Phú Minh");
    expect(view.participants.at(-1)).toMatchObject({
      partyId: "u-1",
      name: null,
    });
    expect(view.contract.startDate).toBe("2026-12-01");
  });
  it("retains unavailable facts as null instead of inferring decisions or names", () => {
    const view = detailOf(
      {
        contract: { ...contract, binding: undefined, lifecycle: undefined },
        milestones: [milestone],
      },
      null,
    );
    expect(view.ruleSetId).toBeNull();
    expect(view.signing).toBeNull();
    expect(view.lifecycle).toBeNull();
    expect(view.milestones[0]).toMatchObject({
      decision: null,
      reasonCode: null,
      requirements: null,
      waitingOn: null,
      payableVnd: null,
    });
    expect(view.totals.paidVnd).toBeNull();
    expect(view.contract.startDate).toBeNull();
    expect(view.contract.status).toBeNull();
    expect(view.participants.map((person) => person.name)).toEqual([
      "Nova An",
      "Phú Minh",
    ]);
  });
  it("uses authoring terms only when there is no signed binding", () => {
    const view = detailOf(
      { contract: { ...contract, binding: undefined }, milestones: [] },
      { ...terms, members: [] },
    );
    expect(view.ruleSetId).toBe("R_SERVICE_NEW");
    expect(view.milestones).toEqual([]);
    expect(view.paymentTermDays).toBe(30);
    expect(view.latePaymentRatePct).toBe("0.02");
  });
  it("projects dispute flags from actual blocking conditions", () => {
    const row = {
      ...milestone,
      pending: [
        {
          key: "DISPUTE",
          kind: "DISPUTE",
          state: "BLOCKING",
          side: "BUYER",
          subject: null,
        },
      ],
    };
    expect(
      detailOf({ contract, milestones: [row] }, terms).contract.openDispute,
    ).toBe(true);
    expect(
      detailOf(
        {
          contract,
          milestones: [
            { ...row, pending: [{ ...row.pending[0], state: "DONE" }] },
          ],
        },
        terms,
      ).contract.openDispute,
    ).toBe(false);
  });
  it("preserves the copied date/display helpers", () => {
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2027-01-01", "2026-12-31")).toBe(-1);
    expect(lowerCase("ĐIỀU KIỆN", "vi")).toBe("điều kiện");
    expect(formatShortDateTime("2026-12-01T00:00:00Z")).toMatch(/^01\/12 /);
  });
});

it("keeps explicit zero terms and unknown member roles without substitutes", () => {
  const view = detailOf(
    { contract, milestones: [] },
    {
      ...terms,
      graceDays: 0,
      penaltyRatePct: "0",
      maxPenaltyPct: "0",
      paymentTermDays: null,
      latePaymentRatePct: null,
      members: [{ userId: "u-2", party: "SUPPLIER" }],
    },
  );
  expect(view.graceDays).toBe(0);
  expect(view.penaltyRatePct).toBe("0");
  expect(view.paymentTermDays).toBeNull();
  expect(view.participants.at(-1)?.role).toBeNull();
});
