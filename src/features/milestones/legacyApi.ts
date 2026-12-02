import { ApiError } from "@scw/api-client";
import type * as Original from "@/shared/api/domain";
import type { WholeVnd } from "./types";
export type VoteChoice = "APPROVE" | "REJECT" | "REQUEST_INFO";
/** Capabilities are explicit until a documented BTL read model exists. */
export const capabilities = {
  decisionDetail: false,
  approvalPreview: false,
  replay: false,
  amendments: false,
  liquidation: false,
  acceptance: false,
  paymentInstruction: false,
  contractFiles: false,
  smartTrace: false,
};
function unavailableOperation<Args extends unknown[], Result>() {
  return async (...args: Args): Promise<Result> => {
    void args;
    throw new ApiError(
      409,
      "FEATURE_UNAVAILABLE",
      "Requested capability is unavailable",
    );
  };
}
export const getMilestoneDetail = unavailableOperation<
  Parameters<typeof Original.getMilestoneDetail>,
  WholeVnd<Awaited<ReturnType<typeof Original.getMilestoneDetail>>>
>();
export const getApprovalView = unavailableOperation<
  Parameters<typeof Original.getApprovalView>,
  WholeVnd<Awaited<ReturnType<typeof Original.getApprovalView>>>
>();
export const getMilestoneTimeline = unavailableOperation<
  Parameters<typeof Original.getMilestoneTimeline>,
  WholeVnd<Awaited<ReturnType<typeof Original.getMilestoneTimeline>>>
>();
export const getSmartContract = unavailableOperation<
  Parameters<typeof Original.getSmartContract>,
  WholeVnd<Awaited<ReturnType<typeof Original.getSmartContract>>>
>();
export const getVerificationBundle = unavailableOperation<
  Parameters<typeof Original.getVerificationBundle>,
  WholeVnd<Awaited<ReturnType<typeof Original.getVerificationBundle>>>
>();
export const requestAcceptance = unavailableOperation<
  Parameters<typeof Original.requestAcceptance>,
  WholeVnd<Awaited<ReturnType<typeof Original.requestAcceptance>>>
>();
export const declineAcceptance = unavailableOperation<
  Parameters<typeof Original.declineAcceptance>,
  WholeVnd<Awaited<ReturnType<typeof Original.declineAcceptance>>>
>();
export const castVote = unavailableOperation<
  Parameters<typeof Original.castVote>,
  WholeVnd<Awaited<ReturnType<typeof Original.castVote>>>
>();
export const proposeLiquidation = unavailableOperation<
  Parameters<typeof Original.proposeLiquidation>,
  WholeVnd<Awaited<ReturnType<typeof Original.proposeLiquidation>>>
>();
export const decideLiquidation = unavailableOperation<
  Parameters<typeof Original.decideLiquidation>,
  WholeVnd<Awaited<ReturnType<typeof Original.decideLiquidation>>>
>();
export const withdrawLiquidation = unavailableOperation<
  Parameters<typeof Original.withdrawLiquidation>,
  WholeVnd<Awaited<ReturnType<typeof Original.withdrawLiquidation>>>
>();
export const proposeAmendment = unavailableOperation<
  Parameters<typeof Original.proposeAmendment>,
  WholeVnd<Awaited<ReturnType<typeof Original.proposeAmendment>>>
>();
export const decideAmendment = unavailableOperation<
  Parameters<typeof Original.decideAmendment>,
  WholeVnd<Awaited<ReturnType<typeof Original.decideAmendment>>>
>();
export const withdrawAmendment = unavailableOperation<
  Parameters<typeof Original.withdrawAmendment>,
  WholeVnd<Awaited<ReturnType<typeof Original.withdrawAmendment>>>
>();
export const retryPaymentDelivery = unavailableOperation<
  Parameters<typeof Original.retryPaymentDelivery>,
  WholeVnd<Awaited<ReturnType<typeof Original.retryPaymentDelivery>>>
>();
export const transferToAccounting = unavailableOperation<
  Parameters<typeof Original.transferToAccounting>,
  WholeVnd<Awaited<ReturnType<typeof Original.transferToAccounting>>>
>();
export const proposeException = unavailableOperation<
  Parameters<typeof Original.proposeException>,
  WholeVnd<Awaited<ReturnType<typeof Original.proposeException>>>
>();
export const decideException = unavailableOperation<
  Parameters<typeof Original.decideException>,
  WholeVnd<Awaited<ReturnType<typeof Original.decideException>>>
>();
