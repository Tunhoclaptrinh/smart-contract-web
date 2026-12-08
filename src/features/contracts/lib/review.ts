import type {
  Confirmation,
  Contract,
  ContractState,
  Party,
  ReviewAction,
} from "../types";
import { REVIEW_ACTIONS } from "../types";

/**
 * The steps of the contract state machine (BR-A02) the web offers, as the contract service has
 * them (`service/src/contracts/transitions.ts`): from which states, and whose step it is. The
 * buttons follow it; the service refuses the same moves with 409 INVALID_TRANSITION or 403.
 *
 * As CodeCash, a finished draft goes straight to signing (SEND_TO_SIGN) and the supplier signs or
 * refuses at their turn; REOPEN takes it back to a draft. The review round (SUBMIT_REVIEW) is no
 * longer offered; REQUEST_CHANGES and CONFIRM stay for contracts already in review.
 */
export const REVIEW_TRANSITIONS: Record<
  ReviewAction,
  { from: readonly ContractState[]; by: Party | "MEMBER" }
> = {
  SEND_TO_SIGN: { from: ["DRAFT", "CHANGES_REQUESTED"], by: "BUYER" },
  REOPEN: { from: ["AGREED"], by: "BUYER" },
  REQUEST_CHANGES: { from: ["IN_REVIEW"], by: "SUPPLIER" },
  CONFIRM: { from: ["IN_REVIEW"], by: "MEMBER" },
  CANCEL: {
    from: ["DRAFT", "IN_REVIEW", "CHANGES_REQUESTED", "AGREED"],
    by: "BUYER",
  },
};

/** Steps that must say why: the supplier's change request needs one, a cancel may have one. */
export const REASON: Partial<Record<ReviewAction, "required" | "optional">> = {
  REQUEST_CHANGES: "required",
  CANCEL: "optional",
};

/** The confirmation of a party for the version shown, if it has given one (BR-A08). */
export const confirmationOf = (
  contract: Pick<Contract, "confirmations" | "version">,
  party: Party,
): Confirmation | undefined =>
  contract.confirmations.find(
    (item) => item.party === party && item.contractVersion === contract.version,
  );

/**
 * The steps the caller may take now: open from the state, theirs by party, and for the buyer's
 * steps the drafting permission. A party that has confirmed this version is not asked again.
 */
export function reviewActions(
  contract: Pick<Contract, "state" | "confirmations" | "version">,
  party: Party | null,
  canDraft: boolean,
): ReviewAction[] {
  if (!party) return [];
  return REVIEW_ACTIONS.filter((action) => {
    const { from, by } = REVIEW_TRANSITIONS[action];
    if (!from.includes(contract.state)) return false;
    if (by === "BUYER") return party === "BUYER" && canDraft;
    if (by === "SUPPLIER") return party === "SUPPLIER";
    return !confirmationOf(contract, party);
  });
}

/**
 * Comments belong to the review round: open on contracts still in it, closed from AGREED on and
 * once cancelled. A draft sent straight to signing has no thread (as CodeCash).
 */
export const canComment = (state: ContractState) =>
  state === "IN_REVIEW" || state === "CHANGES_REQUESTED";

/**
 * Whether the contract went through the old review round (in it now, or agreed by confirmations):
 * only then are its thread and the parties' confirmations shown. A draft sent straight to signing
 * has neither, as CodeCash.
 */
export const hadReview = (
  contract: Pick<Contract, "state" | "confirmations">,
) => canComment(contract.state) || contract.confirmations.length > 0;
