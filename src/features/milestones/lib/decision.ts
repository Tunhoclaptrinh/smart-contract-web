import type { Evaluation, EvaluationTrace, RuleSetVersion } from "../types";

export function traceMatchesEvaluation(
  trace: EvaluationTrace,
  evaluation: Evaluation,
) {
  const expected = evaluation.trace;
  const names = Object.keys(expected.variables);
  return (
    trace.rules.length === expected.rules.length &&
    trace.rules.every(
      (rule, index) =>
        rule.ruleId === expected.rules[index]?.ruleId &&
        rule.outcome === expected.rules[index]?.outcome,
    ) &&
    names.length === Object.keys(trace.variables).length &&
    names.every((name) => trace.variables[name] === expected.variables[name]) &&
    trace.penalty?.exact === expected.penalty?.exact
  );
}

export function rulesFor(evaluation: Evaluation, versions: RuleSetVersion[]) {
  const ref = evaluation.reproducibility.ruleSet;
  const version = versions.find(
    (row) =>
      row.id === ref.id &&
      row.version === ref.version &&
      row.sha256 === ref.sha256 &&
      row.status === "PUBLISHED",
  );
  return version
    ? Object.values(version.scopes).flatMap((scope) => scope.rules)
    : [];
}
