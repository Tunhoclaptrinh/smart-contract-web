import type * as Workflow from "@scw/contracts";

/** Ported presentation models use canonical whole-VND strings at every monetary field. */
export type WholeVnd<T> = T extends readonly (infer Item)[]
  ? WholeVnd<Item>[]
  : T extends object
    ? {
        [
          Key in keyof T as Key extends `${infer Prefix}Million`
            ? `${Prefix}Vnd`
            : Key
        ]: WholeVnd<T[Key]>;
      }
    : T;

export type AcceptanceRequest = WholeVnd<Workflow.AcceptanceRequest>;
export type Amendment = WholeVnd<Workflow.Amendment>;
export type ApprovalSlot = WholeVnd<Workflow.ApprovalSlot>;
export type ApprovalView = WholeVnd<Workflow.ApprovalView>;
export type Attachment = WholeVnd<Workflow.Attachment>;
export type ClassifiedEvent = WholeVnd<Workflow.ClassifiedEvent>;
export type ContractLifecycle = WholeVnd<Workflow.ContractLifecycle>;
export type ContractNotice = WholeVnd<Workflow.ContractNotice>;
export type ContractOverview = WholeVnd<Workflow.ContractOverview>;
export type Decision = WholeVnd<Workflow.Decision>;
export type EventRow = WholeVnd<Workflow.EventRow>;
export type EvidenceSlot = WholeVnd<Workflow.EvidenceSlot>;
export type EvidenceWorkspace = WholeVnd<Workflow.EvidenceWorkspace>;
export type ExceptionRequest = WholeVnd<Workflow.ExceptionRequest>;
export type InvoiceData = WholeVnd<Workflow.InvoiceData>;
export type LifecycleStage = WholeVnd<Workflow.LifecycleStage>;
export type LifecycleStageState = WholeVnd<Workflow.LifecycleStageState>;
export type Liquidation = WholeVnd<Workflow.Liquidation>;
export type MilestoneDetail = WholeVnd<Workflow.MilestoneDetail>;
export type MilestoneRow = WholeVnd<Workflow.MilestoneRow>;
export type MilestoneStatus = WholeVnd<Workflow.MilestoneStatus>;
export type PaymentInstruction = WholeVnd<Workflow.PaymentInstruction>;
export type PendingItem = WholeVnd<Workflow.PendingItem>;
export type PersonRef = WholeVnd<Workflow.PersonRef>;
export type Requirement = WholeVnd<Workflow.Requirement>;
export type Role = WholeVnd<Workflow.Role>;
export type RuleOutcome = WholeVnd<Workflow.RuleOutcome>;
export type Side = WholeVnd<Workflow.Side>;
export type SmartContractView = WholeVnd<Workflow.SmartContractView>;
export type TaskGroup = WholeVnd<Workflow.TaskGroup>;
export type TaskKind = WholeVnd<Workflow.TaskKind>;
export type TaskRow = WholeVnd<Workflow.TaskRow>;
export type TaskWaitingFor = WholeVnd<Workflow.TaskWaitingFor>;
export type TimelineEntry = WholeVnd<Workflow.TimelineEntry>;
export type TimelinePoint = WholeVnd<Workflow.TimelinePoint>;
export type WaitingOn = WholeVnd<Workflow.WaitingOn>;

/** Decision service OpenAPI models; amounts are whole-VND strings, never legacy millions. */
export interface EvaluationFacts {
  evidence?: string[];
  requiredEventCount?: number;
  validRequiredEventCount?: number;
  missing?: string[];
  unauthorized?: string[];
  duplicates?: [string, string][];
  unrelated?: string[];
  voided?: string[];
  openDispute?: boolean;
  openDisputeIds?: string[];
  validRejectionCount?: number;
  approvalRequired?: boolean;
  validApprovalCount?: number;
  quorum?: number;
  daysLate?: number;
  completedAt?: string | null;
  conditionsMet?: string[];
  missingConditions?: string[];
  issues?: string[];
  notes?: string[];
  warnings?: string[];
}

export interface EvaluationTrace {
  rules: { ruleId: string; outcome: RuleOutcome }[];
  variables: Record<string, string | boolean | null>;
  penalty?: { exact: string };
}

export interface Evaluation {
  evaluationId?: string;
  persisted: boolean;
  dryRun: boolean;
  milestoneId: string;
  contractId: string;
  evaluatedAt: string;
  decision: Decision;
  paysOut: boolean;
  reasonCode: string;
  ruleId: string;
  milestoneStatus: MilestoneStatus;
  selection: Workflow.RuleSelection;
  amounts: { plannedVnd: string; payableVnd: string; penaltyVnd: string };
  confidence: { score: string; factors: string[] };
  legalWarning?: boolean;
  facts: EvaluationFacts;
  trace: EvaluationTrace;
  reproducibility: {
    ruleSet: { id: string; version: string; sha256?: string };
    factsSha256: string;
    decisionSha256: string;
    policy: { id: string; version: string; hash: string; switches: string[] };
    engine: { specVersion: string; build: string };
  };
}

export interface StoredRule {
  rule_id: string;
  priority: string;
  condition_expression: string;
  decision: Decision;
  reason_code: string;
  penalty_amount_formula: string;
  payable_amount_formula: string;
  release_rule_code: string;
  active: "TRUE";
}

export interface RuleSetVersion {
  id: string;
  version: string;
  status: "DRAFT" | "PUBLISHED";
  sha256: string;
  scopes: Record<string, { milestoneType: string; rules: StoredRule[] }>;
  createdAt: string;
  publishedAt: string | null;
}

export interface RuleDraftInput {
  ruleId: string;
  priority: number;
  conditionExpression: string;
  decision: Decision;
  reasonCode: string;
  penaltyAmountFormula: string;
  payableAmountFormula: string;
}

export interface RuleScopeDraftInput {
  milestoneType: string;
  rules: RuleDraftInput[];
}

export interface RuleSetDraftInput {
  id: string;
  version: string;
  scopes: Record<string, RuleScopeDraftInput>;
}

export interface EvaluationRequestInput {
  schema: "SCW_MILESTONE_FACTS_V1";
  dryRun: boolean;
  ruleSet: { id: string; version: string };
  contract: Record<string, unknown>;
  milestone: Record<string, unknown>;
  events: Record<string, unknown>[];
  referencedEvents?: Record<string, unknown>[];
  parties: Record<string, unknown>[];
  voidedEventIds?: string[];
}
