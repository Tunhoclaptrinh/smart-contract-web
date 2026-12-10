import { describe, expect, it } from "vitest";
import type { ContractTemplate, Milestone } from "../types";
import { APPROVAL_ROLES, clauseOf, ruleSetOptions } from "./digitize";

const template = (
  id: string,
  contractType: ContractTemplate["contractType"],
  ruleSetId?: string,
  active = true,
) => ({ id, contractType, ruleSetId, active }) as ContractTemplate;

const milestone = (more: Partial<Milestone>) =>
  ({
    sequence: 1,
    type: "SIGNING",
    latePenalty: false,
    approval: "NONE",
    ...more,
  }) as Milestone;

describe("digitize helpers", () => {
  it("offers the rule sets of the active templates of the same type, once each", () => {
    expect(
      ruleSetOptions(
        [
          template("A", "GOODS_SUPPLY", "R_GOODS_STD"),
          template("B", "GOODS_SUPPLY", "R_GOODS_STD"),
          template("C", "GOODS_SUPPLY", "R_GOODS_FAST"),
          template("D", "SERVICES", "R_SERVICE_STD"),
          template("E", "GOODS_SUPPLY", "R_OLD", false),
          template("F", "GOODS_SUPPLY"),
        ],
        "GOODS_SUPPLY",
      ),
    ).toEqual(["R_GOODS_STD", "R_GOODS_FAST"]);
  });

  it("an automatic policy needs no approver; dual approval needs two", () => {
    expect(APPROVAL_ROLES.AUTO_IF_ALL_CONDITIONS).toEqual([]);
    expect(APPROVAL_ROLES.DUAL_APPROVAL).toHaveLength(2);
  });

  it("a row points to its delivery, penalty, approval or else the total clause", () => {
    expect(clauseOf(milestone({ type: "DELIVERY" }))).toBe("DELIVERY");
    expect(clauseOf(milestone({ latePenalty: true }))).toBe("LATE_PENALTY");
    expect(clauseOf(milestone({ approval: "CONTRACT" }))).toBe("APPROVALS");
    expect(clauseOf(milestone({}))).toBe("TOTAL_VALUE");
  });
});
