import type { Tone } from "@/shared/ui/ToneTag";
import type { ContractState, ContractSummary, Party } from "../types";

/** Colour of a state tag: open drafting work, waiting on the other party, done, or stopped. */
export const STATE_TONE: Record<ContractState, Tone> = {
  DRAFT: "neutral",
  IN_REVIEW: "primary",
  CHANGES_REQUESTED: "warning",
  AGREED: "indigo",
  SIGNING: "orange",
  ACTIVE: "success",
  CANCELLED: "danger",
};

/**
 * The caller's party in a contract, from their organization (as the service decides it): the
 * buyer's company, the supplier's, or null for a reader of neither (an auditor).
 */
export function partyOf(
  organizationId: string,
  contract: Pick<ContractSummary, "organizationId" | "supplierId">,
): Party | null {
  if (organizationId === contract.organizationId) return "BUYER";
  if (organizationId === contract.supplierId) return "SUPPLIER";
  return null;
}

/** The buyer may still change the terms: a draft, or one the supplier sent back. */
export const isEditableDraft = (state: ContractState) =>
  state === "DRAFT" || state === "CHANGES_REQUESTED";

/** The terms are still being drafted or discussed: the screen to open is the review. */
export const isOpenForReview = (state: ContractState) =>
  isEditableDraft(state) || state === "IN_REVIEW";

/** Who the contract waits on in each state, as the review and signing go (PHAN_TICH_THIET_KE §5.1). */
export type Waiting = "BUYER" | "BOTH" | "SIGNERS" | "EXECUTION" | null;
export const WAITING_ON: Record<ContractState, Waiting> = {
  DRAFT: "BUYER",
  CHANGES_REQUESTED: "BUYER",
  IN_REVIEW: "BOTH",
  AGREED: "SIGNERS",
  SIGNING: "SIGNERS",
  ACTIVE: "EXECUTION",
  CANCELLED: null,
};

/**
 * Whether the next step is the caller's: the buyer's drafters edit a draft, a member of either
 * party confirms in review or signs. A reader of neither party never has a turn.
 */
export function isMyTurn(
  state: ContractState,
  party: Party | null,
  canDraft: boolean,
): boolean {
  const on = WAITING_ON[state];
  if (!party) return false;
  if (on === "BUYER") return party === "BUYER" && canDraft;
  return on === "BOTH" || on === "SIGNERS";
}
