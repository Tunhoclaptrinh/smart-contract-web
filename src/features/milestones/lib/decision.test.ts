import { describe, expect, it } from "vitest";
import sample from "../test/decision-fixture.json";
import { contract, milestone } from "../test/fixtures";
import type { Evaluation, RuleSetVersion, StoredRule } from "../types";
import { rulesFor, traceMatchesEvaluation } from "./decision";
import { detailOf, milestoneWithDecision } from "./detail";

const evaluation = sample as Evaluation;
const rule: StoredRule = {
  rule_id: evaluation.ruleId,
  priority: "70",
  condition_expression: "ELSE",
  decision: "HOLD",
  reason_code: "UNRESOLVED_CONDITION",
  payable_amount_formula: "0",
  penalty_amount_formula: "0",
  release_rule_code: "scope",
  active: "TRUE",
};
const version: RuleSetVersion = {
  id: "R_SERVICE_STD",
  version: "1.0.0",
  sha256: evaluation.reproducibility.ruleSet.sha256!,
  status: "PUBLISHED",
  scopes: { scope: { milestoneType: "SERVICE_COMPLETED", rules: [rule] } },
  createdAt: evaluation.evaluatedAt,
  publishedAt: evaluation.evaluatedAt,
};

describe("stored decision display mapping", () => {
  it("joins rule definitions only by ID, version, hash and published status", () => {
    expect(rulesFor(evaluation, [version])).toEqual([rule]);
    for (const changed of [
      { id: "other" },
      { version: "2" },
      { sha256: "00" },
      { status: "DRAFT" as const },
    ])
      expect(rulesFor(evaluation, [{ ...version, ...changed }])).toEqual([]);
  });
  it("matches traces independently of object key ordering", () => {
    const trace = structuredClone(evaluation.trace);
    trace.variables = Object.fromEntries(
      Object.entries(trace.variables).reverse(),
    );
    expect(traceMatchesEvaluation(trace, evaluation)).toBe(true);
  });
  it.each([
    "rules",
    "outcome",
    "variable",
    "extraVariable",
    "penalty",
    "noPenalty",
  ])("rejects a mismatching %s", (change) => {
    const trace = structuredClone(evaluation.trace);
    if (change === "rules") trace.rules = [];
    if (change === "outcome") trace.rules[0]!.outcome = "FAILED";
    if (change === "variable") trace.variables.open_dispute = true;
    if (change === "extraVariable") trace.variables.extra = "data";
    if (change === "penalty") trace.penalty = { exact: "1/2" };
    if (change === "noPenalty") delete trace.penalty;
    expect(traceMatchesEvaluation(trace, evaluation)).toBe(false);
  });
  it("copies facts and money exactly while keeping the execution state", () => {
    const row = detailOf({ contract, milestones: [milestone] }, null)
      .milestones[0]!;
    const enriched = milestoneWithDecision(row, evaluation);
    expect(enriched.decision).toBe("RELEASE");
    expect(enriched.payableVnd).toBe("9007199254740993");
    expect(enriched.status).toBe(milestone.status);
    expect(enriched.completedAt).toBe(evaluation.facts.completedAt);
    expect(milestoneWithDecision(row, null)).toBe(row);
    expect(
      milestoneWithDecision(row, { ...evaluation, facts: {} }).validApprovals,
    ).toBeNull();
  });
});
