import type { ApprovalPolicy, Contract, ContractTemplate } from "../types";

/**
 * Who approves a milestone that needs the contract's approval, by the approval policy (the same
 * table as the contract package, service `package.ts`): an automatic policy approves by its
 * conditions, so nobody.
 */
export const APPROVAL_ROLES: Record<ApprovalPolicy, string[]> = {
  AUTO_IF_ALL_CONDITIONS: [],
  SINGLE_BUYER_APPROVAL: ["CONTRACT_OWNER"],
  DUAL_APPROVAL: ["CONTRACT_OWNER", "SECONDARY_APPROVER"],
  FINANCE_PLUS_OWNER: ["CONTRACT_OWNER", "FINANCE_APPROVER"],
};

/** The rule sets a contract may follow: those of the active templates of its type, each once. */
export function ruleSetOptions(
  templates: ContractTemplate[],
  type: Contract["type"],
): string[] {
  const ids = templates
    .filter((t) => t.active && t.contractType === type && t.ruleSetId)
    .map((t) => t.ruleSetId!);
  return [...new Set(ids)];
}

/** The clauses of the sample contract text each digitised value comes from (CodeCash's source box). */
export type SourceClauseKind =
  "TOTAL_VALUE" | "LATE_PENALTY" | "DELIVERY" | "APPROVALS";

/** The article of the illustrative contract text (`ContractPreview`) a clause sits in. */
export const CLAUSE_ARTICLE: Record<SourceClauseKind, number> = {
  TOTAL_VALUE: 1,
  LATE_PENALTY: 2,
  DELIVERY: 3,
  APPROVALS: 4,
};

/** The clause a milestone row points to: its delivery, its penalty, else the total. */
export function clauseOf(
  milestone: Contract["milestones"][number],
): SourceClauseKind {
  if (milestone.type === "DELIVERY") return "DELIVERY";
  if (milestone.latePenalty) return "LATE_PENALTY";
  if (milestone.approval === "CONTRACT") return "APPROVALS";
  return "TOTAL_VALUE";
}
