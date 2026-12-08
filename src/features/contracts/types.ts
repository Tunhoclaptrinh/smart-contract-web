import type { DeviationReview, TermWarning } from "./lib/standards";
import type { ApprovalTier } from "./lib/draftForm";
import type { ListPage } from "@scw/contracts";
import type { Side } from "@scw/contracts";

/**
 * Shapes of the contract service (`../btl-backend-contract/service/openapi.yaml`). Money and
 * percentages are decimal strings, never floats; dates are ISO `YYYY-MM-DD`.
 */

export const CONTRACT_STATES = [
  "DRAFT",
  "IN_REVIEW",
  "CHANGES_REQUESTED",
  "AGREED",
  "SIGNING",
  "ACTIVE",
  "CANCELLED",
] as const;
export type ContractState = (typeof CONTRACT_STATES)[number];

/**
 * A contract type code: the four Data Pack ones or any the administrator adds
 * (`GET /templates/contract-types`); its name comes from that list.
 */
export type ContractType = string;

/** A contract type as the contract service manages it (`/templates/contract-types`). */
export interface ContractTypeRow {
  code: string;
  version: number;
  name: string;
  description: string;
  /** The rule set of decision (TV5) the type's milestones are scored by. */
  ruleSetId: string;
  ruleSetVersion: string;
  legalProfile: string;
  /** The milestone template a new draft of the type starts from. */
  defaultWorkflowId: string | null;
  workflowCount: number;
  active: boolean;
  origin: string;
  /** The company that owns the row; null or absent: shared by the platform. */
  organizationId?: string | null;
  updatedAt?: string;
}

/** One stage of a milestone template: one milestone of a draft cut from it. */
export interface WorkflowStage {
  sequence: number;
  /** The milestone type decision scores (a scope of the rule set). */
  type: string;
  name: string;
  /** Share of the contract value, "40.00". */
  paymentPercent: string;
  eventTypes: string[];
  latePenalty: boolean;
  /** Days from the contract start to the due date. */
  offsetDays: number;
  approval?: "CONTRACT" | "NONE";
}

/** A milestone template (workflow) of a contract type (`/templates/workflows`). */
export interface Workflow {
  id: string;
  version: number;
  name: string;
  description: string;
  contractType: ContractType;
  ruleSetId: string;
  ruleSetVersion: string;
  active: boolean;
  origin: string;
  stages: WorkflowStage[];
  updatedAt?: string;
  /** The company that owns the row; null or absent: shared by the platform. */
  organizationId?: string | null;
}

/** A rule set release the catalogue knows, with the milestone types it scores. */
/** What a ticked milestone of a rule set starts with (`GET /templates/rule-sets`). */
export interface MilestoneDefault {
  type: string;
  name: string;
  eventTypes: string[];
  latePenalty: boolean;
  offsetDays: number;
}

/** A milestone type of a rule set (`GET /templates/milestone-types`), managed as data. */
export interface MilestoneTypeRow extends MilestoneDefault {
  /** `<ruleSetId>:<type>`. */
  id: string;
  version: number;
  ruleSetId: string;
  description: string;
  active: boolean;
  origin: "SEED" | "APP";
  /** The company that owns the row; null or absent: shared by the platform. */
  organizationId?: string | null;
}

export interface RuleSetOption {
  ruleSetId: string;
  ruleSetVersion: string;
  milestoneTypes: string[];
  /** In contract order; absent from an older service. */
  milestones?: MilestoneDefault[];
}

/** A party of the contract: the buyer's company or the supplier's. */
export type Party = Side;

/**
 * A supplier with no account yet, as the contract names it: the draft keeps it until a company
 * with the same tax code registers (the contract service links it) or the drafter picks one.
 */
export interface PendingSupplier {
  name: string;
  /** Mã số thuế: 10 digits, or 10 and a 3-digit branch. */
  taxCode: string;
}

/** One row of `GET /contracts`. */
export interface ContractSummary {
  id: string;
  code: string;
  title: string;
  state: ContractState;
  type: ContractType;
  /** The buyer organization. */
  organizationId: string;
  /** Null while the supplier has no account (`pendingSupplier`). */
  supplierId: string | null;
  pendingSupplier?: PendingSupplier | null;
  /** Whole VND, e.g. "1250500000" (money-vnd.v1). */
  valueVnd: string;
  startDate: string;
  endDate: string;
  version: number;
  updatedAt: string;
  /** Names stored with the contract (null on older rows), the policy and the caller's turn. */
  buyerName?: string | null;
  supplierName?: string | null;
  approvalPolicy?: ApprovalPolicy;
  yourTurn?: boolean;
}

/** One page of `GET /contracts`, as the service sends it (the shared list query). */
export interface ContractPage {
  items: ContractSummary[];
  total: number;
  page: number;
  pageSize: number;
  limit?: number;
  totalPages?: number;
  scopeTotal?: number;
  facets?: ListPage<ContractSummary>["facets"];
}

export type ApprovalPolicy =
  | "AUTO_IF_ALL_CONDITIONS"
  | "SINGLE_BUYER_APPROVAL"
  | "DUAL_APPROVAL"
  | "FINANCE_PLUS_OWNER";

/**
 * The documents of the Data Pack, seeded into the evidence catalogue (`/templates/evidence-types`);
 * screens offer the catalogue's (`useEvidenceTypes`), so the administrator may add others.
 */
export const EVENT_TYPES = [
  "CONTRACT_SIGNED",
  "KICKOFF_CONFIRMED",
  "REQUIREMENTS_APPROVED",
  "UAT_PASSED",
  "ACCEPTANCE",
  "DELIVERY",
  "INVOICE",
  "GO_LIVE",
  "SERVICE_ACTIVATED",
  "SERVICE_COMPLETED",
  "WARRANTY_COMPLETED",
] as const;
/** A document code of the evidence catalogue (`EventType`, openapi.yaml): no longer a fixed list. */
export type EventType = string;

/** A document type of the catalogue: the party that submits it never changes (BR-A06). */
export interface EvidenceTypeRow {
  type: string;
  version: number;
  name: string;
  description: string;
  side: Party;
  active: boolean;
  origin: "SEED" | "APP";
  updatedAt?: string;
}

/** An active template: signing order and default terms of a new draft. */
export interface ContractTemplate {
  id: string;
  version: number;
  name: string;
  description?: string;
  signerRoles: string;
  contractType: ContractType;
  /** The rule set a contract of this template follows (decision, TV5). */
  ruleSetId?: string;
  ruleSetVersion?: string;
  /** The milestone template a draft of this template starts from; none: the type's default. */
  workflowId?: string | null;
  approvalPolicy: ApprovalPolicy;
  /** Default contract value, whole VND. */
  valueVnd: string;
  graceDays: number;
  penaltyRatePct: string;
  maxPenaltyPct: string;
  active: boolean;
  /** The template text a draft copies (may be empty). */
  documentBody?: string;
  /** Seeded with the service, or added by the administration. */
  origin?: "SEED" | "APP";
  /** The company that owns the row; null or absent: shared by the platform. */
  organizationId?: string | null;
  /** A shared template the caller's company hid from its drafters. */
  hidden?: boolean;
  updatedAt?: string;
}

export interface Signer {
  party: Party;
  userId: string;
}

/** What a member does on one milestone (BR-A07: never both on the same one). */
export interface MilestoneDuty {
  sequence: number;
  duty: "EXECUTOR" | "APPROVER";
}

export interface Member {
  userId: string;
  party: Party;
  role?: string;
  duties?: MilestoneDuty[];
  /** Documents this member submits; each belongs to one party (BR-A06). */
  eventTypes?: EventType[];
}

/** The editable terms of a milestone (`MilestoneInput`). */
export interface MilestoneInput {
  /** The milestone kept; below 1 (a key on screen) for one not saved yet, sent by `type`. */
  sequence: number;
  paymentPercent: string;
  dueDate: string;
  eventTypes?: EventType[];
  latePenalty?: boolean;
  approval?: "CONTRACT" | "NONE";
  /** What the documents must show, in the drafter's words (printed in Article 4). */
  evidenceNote?: string;
}

export interface Milestone extends MilestoneInput {
  type: string;
  name: string;
  /** The milestone's share of the value, whole VND; the service computes it. */
  plannedVnd: string;
  /** WORKFLOW: as cut; EDITED: changed by hand; ADDED: added by the drafter, not in the workflow. */
  source: "WORKFLOW" | "EDITED" | "ADDED";
}

/** One milestone of `PUT /contracts/{id}/milestones`: a kept one by `sequence`, a new one by `type`. */
export type MilestoneEdit = Omit<MilestoneInput, "sequence"> & {
  sequence?: number;
  type?: string;
  /** The name of a "Mốc khác" (`CUSTOM_MILESTONE`), which the drafter gives. */
  name?: string;
};

/**
 * "Mốc khác": the milestone type of every rule set the drafter names. Decision has no rule of its
 * own for it, so a person on the buyer's side always approves it.
 */
export const CUSTOM_MILESTONE = "OTHER";

/** One page of a contract's text, as pdf.js read it from the PDF. */
export interface PageText {
  page: number;
  text: string;
}

/** What may be wrong with a suggested milestone (`POST /contracts/milestone-suggestions`). */
export type SuggestionProblem =
  | "QUOTE_NOT_FOUND"
  | "TYPE_REPLACED"
  | "PERCENT_INVALID"
  | "DUE_DATE_MISSING"
  | "DUE_OUTSIDE_PERIOD";

/** A payment milestone a model read in the company's own contract; the drafter confirms it. */
export interface MilestoneSuggestion {
  sequence: number;
  type: string;
  name: string;
  paymentPercent: string;
  /** The amount the contract gives instead of a share; the service turned it into the share. */
  amountVnd?: string | null;
  dueDate: string | null;
  /** A relative deadline, as the contract words it. */
  dueText: string | null;
  /** A relative deadline, parsed: so many (working) days after an event. */
  dueAfter?: {
    days: number;
    workingDays: boolean;
    from: "SIGNING" | "START" | "OTHER";
  } | null;
  /** The date a relative deadline falls on if signed on the start date: the service's suggestion. */
  suggestedDueDate?: string | null;
  evidenceNote: string | null;
  confidence: "high" | "medium" | "low";
  reason: string;
  /** The contract's sentence the milestone came from, and its page. */
  quote: string;
  page: number;
  problems: SuggestionProblem[];
}

/** The contract's own terms as read from its file, each with its sentence (step 1 fills them). */
export interface ReadTerms {
  title: string | null;
  valueVnd: string | null;
  valueQuote: string | null;
  startDate: string | null;
  endDate: string | null;
  periodQuote: string | null;
  /** An active contract type the contract is about. */
  contractType?: string | null;
  contractTypeQuote?: string | null;
  /** The supplier as the contract names it; the web matches it to an organisation. */
  supplierName?: string | null;
  supplierTaxCode?: string | null;
  supplierQuote?: string | null;
  graceDays?: number | null;
  penaltyRatePct?: string | null;
  maxPenaltyPct?: string | null;
  penaltyQuote?: string | null;
  paymentTermDays?: number | null;
  latePaymentRatePct?: string | null;
  paymentQuote?: string | null;
  problems: (
    | "VALUE_MISSING"
    | "PERIOD_MISSING"
    | "VALUE_QUOTE_NOT_FOUND"
    | "PERIOD_QUOTE_NOT_FOUND"
    | "TYPE_QUOTE_NOT_FOUND"
    | "SUPPLIER_QUOTE_NOT_FOUND"
    | "PENALTY_QUOTE_NOT_FOUND"
    | "PAYMENT_QUOTE_NOT_FOUND"
  )[]; /** The groups read that the model had to guess: shown unticked, to be checked first. */
  unsure?: ReadTermGroup[];
}

export type ReadTermGroup =
  "contractType" | "value" | "period" | "supplier" | "penalty" | "payment";

export interface MilestoneSuggestions {
  terms: ReadTerms;
  milestones: MilestoneSuggestion[];
  totalPercent: string;
  problems: ("NONE_FOUND" | "TOTAL_NOT_100" | "TOO_MANY")[];
  model: string;
}

/** A milestone of the workflow the drafter removed (`removedMilestones`). */
export interface RemovedMilestone {
  type: string;
  name: string;
}

export interface Confirmation {
  party: Party;
  organizationId: string;
  userId: string;
  contractVersion: number;
  confirmedAt: string;
}

/** The terms a drafter writes (`ContractPatch`); POST adds the template. */
export interface ContractTerms {
  title: string;
  type: ContractType;
  /** The supplier company, or `pendingSupplier` while it has no account. */
  supplierId?: string;
  pendingSupplier?: PendingSupplier;
  /** Whole VND (money-vnd.v1). */
  valueVnd: string;
  startDate: string;
  endDate: string;
  approvalPolicy?: ApprovalPolicy;
  graceDays?: number;
  penaltyRatePct?: string;
  maxPenaltyPct?: string;
  paymentTermDays?: number | null;
  latePaymentRatePct?: string | null;
  signers?: Signer[];
  /** A rule set of a template of the same type (PATCH only); the service pins its version. */
  ruleSetId?: string;
  documentBody?: string;
  reviewerId?: string;
}

/** A file of the contract stored by signing (`POST /documents`); contract keeps the reference. */
export interface DocumentRef {
  id: string;
  name: string;
  kind: "PDF" | "DOCX";
  size: number;
}

/** One contract with everything the drafting and the review show (`Contract`). */
export interface Contract extends ContractSummary {
  /** Company names stored with the terms (openapi.yaml): the buyer's from its token, the supplier's stated or confirmed. */
  buyerName?: string | null;
  supplierName?: string | null;
  /** The rule set pinned from the template (or chosen), used by decision when the contract runs. */
  ruleSetId?: string;
  ruleSetVersion?: string;
  templateId: string;
  templateVersion: number;
  /** The template as it was when the draft was made; `signerRoles` is its signing order. */
  templateSnapshot?: { id: string; name: string; signerRoles?: string };
  workflowTemplate: string;
  reviewerId: string | null;
  approvalPolicy: ApprovalPolicy;
  legalProfile: "COMMERCIAL";
  graceDays: number;
  penaltyRatePct: string;
  maxPenaltyPct: string;
  paymentTermDays: number | null;
  latePaymentRatePct: string | null;
  /** The contract's own text (CodeCash "Nội dung riêng"); empty uses the template's. */
  documentBody?: string;
  /** The contract file and appendices uploaded to signing; signing signs `documentId`. */
  document?: DocumentRef | null;
  documentId?: string | null;
  appendices?: DocumentRef[];
  signers: Signer[];
  milestones: Milestone[];
  /** Milestones of the workflow the drafter removed; with ADDED ones, how the draft differs. */
  removedMilestones?: RemovedMilestone[];
  members: Member[];
  confirmations: Confirmation[];
  changeRequest: { userId: string; reason: string; requestedAt: string } | null;
  cancelReason: string | null;
  activatedAt: string | null;
  createdAt: string;
  /** The buyer's view only: terms that miss the company's standard terms (a warning, not a block). */
  termWarnings?: TermWarning[];
  /** Buyer only: a term is beyond the fallback, so a legal reviewer approves before signing. */
  deviationRequired?: boolean;
  deviationReview?: DeviationReview | null;
  deviationReviews?: DeviationReview[];
  /** Buyer only: the approval tiers the draft started with (null: an older draft). */
  approvalTiers?: ApprovalTier[] | null;
}

/** A step of the contract's life a member takes (`POST /contracts/{id}/transitions`). */
export const REVIEW_ACTIONS = [
  "SEND_TO_SIGN",
  "REOPEN",
  "REQUEST_CHANGES",
  "CONFIRM",
  "CANCEL",
] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

/** One comment of the review thread; never edited or removed. */
export interface ContractComment {
  id: string;
  contractId: string;
  userId: string;
  party: Party;
  text: string;
  createdAt: string;
}
