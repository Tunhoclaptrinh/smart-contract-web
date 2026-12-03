import type { ContractRule } from "@scw/contracts";
import type {
  ApprovalPolicy,
  Contract,
  ContractTemplate,
  EventType,
  Party,
} from "../types";
import { EVENT_SIDE } from "./members";
import { isEditableDraft } from "./states";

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

/**
 * Where a digitised value stands (CodeCash `SourceStatus`): the BTL cuts milestones from the
 * workflow of the contract type (MATCH) or the drafter corrected them (EDITED); it reads no text,
 * so no milestone waits for a date to be confirmed.
 */
export type SourceStatus =
  "MATCH" | "NEEDS_CONFIRMATION" | "CONFIRMED" | "EDITED";

export interface SourceClause {
  kind: SourceClauseKind;
  article: number;
  page: number | null;
  quote: string | null;
}

/** One milestone as the digitising page shows it (CodeCash `DigitizedMilestone`, whole VND). */
export interface DigitizedMilestone {
  sequence: number;
  type: string;
  name: string;
  valueVnd: string;
  paymentPercent: string;
  dueDate: string | null;
  eventTypes: EventType[];
  documents: { eventType: EventType; side: Party }[];
  approvalRoles: string[];
  penalty: { ratePct: string; capPct: string; graceDays: number } | null;
  source: SourceStatus;
  sourceClause: SourceClauseKind | null;
  relativeTermMonths: number | null;
}

/** The digitised contract (CodeCash `Digitization`), built from the contract service's record. */
export interface Digitization {
  contractCode: string;
  contractValueVnd: string;
  clauses: SourceClause[];
  milestones: DigitizedMilestone[];
  approvers: string[];
  requiredApprovals: number;
  suggestedDueDate: string | null;
  locked: boolean;
  /** Whether the drafter corrected the milestones by hand; the service keeps no name or time. */
  edited: { by: string; at: string } | null;
  /** The contract's own rules: the BTL's decision service takes none yet. */
  contractRules: ContractRule[];
  contractRulesEdited: { by: string; at: string } | null;
}

/**
 * The contract in the shape CodeCash's digitising page reads: the same milestones, documents with
 * their side (BR-A06), the policy's approvers, the penalty of the contract on each penalised
 * milestone, and the clauses of the illustrative text. Locked from review on (BR-A02).
 */
export function toDigitization(contract: Contract): Digitization {
  const approvers = APPROVAL_ROLES[contract.approvalPolicy];
  const editedAny = contract.milestones.some((m) => m.source === "EDITED");
  return {
    contractCode: contract.code,
    contractValueVnd: contract.valueVnd,
    clauses: (Object.keys(CLAUSE_ARTICLE) as SourceClauseKind[]).map(
      (kind) => ({
        kind,
        article: CLAUSE_ARTICLE[kind],
        page: null,
        quote: null,
      }),
    ),
    milestones: contract.milestones.map((m) => ({
      sequence: m.sequence,
      type: m.type,
      name: m.name,
      valueVnd: m.plannedVnd,
      paymentPercent: m.paymentPercent,
      dueDate: m.dueDate || null,
      eventTypes: m.eventTypes ?? [],
      documents: (m.eventTypes ?? []).map((eventType) => ({
        eventType,
        side: EVENT_SIDE[eventType],
      })),
      approvalRoles: m.approval === "NONE" ? [] : approvers,
      penalty: m.latePenalty
        ? {
            ratePct: contract.penaltyRatePct,
            capPct: contract.maxPenaltyPct,
            graceDays: contract.graceDays,
          }
        : null,
      source: m.source === "EDITED" ? "EDITED" : "MATCH",
      sourceClause: clauseOf(m),
      relativeTermMonths: null,
    })),
    approvers,
    requiredApprovals: approvers.length,
    suggestedDueDate: null,
    locked: !isEditableDraft(contract.state),
    edited: editedAny ? { by: "", at: contract.updatedAt } : null,
    contractRules: [],
    contractRulesEdited: null,
  };
}
