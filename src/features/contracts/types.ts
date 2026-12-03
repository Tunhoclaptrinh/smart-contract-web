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

export type ContractType =
  "GOODS_SUPPLY" | "SERVICES" | "SOFTWARE_IMPLEMENTATION" | "MAINTENANCE";

/** A party of the contract: the buyer's company or the supplier's. */
export type Party = Side;

/** One row of `GET /contracts`. */
export interface ContractSummary {
  id: string;
  code: string;
  title: string;
  state: ContractState;
  type: ContractType;
  /** The buyer organization. */
  organizationId: string;
  supplierId: string;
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

/** A document a milestone needs (`EventType`, openapi.yaml). */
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
export type EventType = (typeof EVENT_TYPES)[number];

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
  sequence: number;
  paymentPercent: string;
  dueDate: string;
  eventTypes?: EventType[];
  latePenalty?: boolean;
  approval?: "CONTRACT" | "NONE";
}

export interface Milestone extends MilestoneInput {
  type: string;
  name: string;
  /** The milestone's share of the value, whole VND; the service computes it. */
  plannedVnd: string;
  source: "WORKFLOW" | "EDITED";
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
  supplierId: string;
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
  members: Member[];
  confirmations: Confirmation[];
  changeRequest: { userId: string; reason: string; requestedAt: string } | null;
  cancelReason: string | null;
  activatedAt: string | null;
  createdAt: string;
}

/** A step of the contract's life a member takes (`POST /contracts/{id}/transitions`). */
export const REVIEW_ACTIONS = [
  "SUBMIT_REVIEW",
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
