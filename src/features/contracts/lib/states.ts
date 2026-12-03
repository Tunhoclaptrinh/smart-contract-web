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
