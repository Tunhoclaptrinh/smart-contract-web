import type { Contract } from "@/features/contracts/types";
import type { Evaluation } from "../types";
import type { ContractLifecycleView, Execution, Milestone } from "../api";
import type {
  ContractOverview as FullOverview,
  Requirement,
  WaitingOn,
  TimelineEntry,
  EventRow,
} from "../types";

export type DetailMilestone = Milestone & {
  type?: string;
  decision: Evaluation["decision"] | null;
  reasonCode: string | null;
  payableVnd: string | null;
  penaltyVnd: string | null;
  completedAt: string | null;
  daysLate: number | null;
  requirements: Requirement[] | null;
  approvalRequired: boolean | null;
  validApprovals: number | null;
  quorum: number | null;
  waitingOn: WaitingOn[] | null;
};
export interface ContractOverview {
  source: { contract: Execution; milestones: Milestone[] };
  terms: Contract | null;
  contract: Execution & {
    status: string | null;
    origin: null;
    openDispute: boolean;
    signing: Execution["binding"] | null;
    signingDate: null;
    startDate: string | null;
    endDate: string | null;
    approvalPolicy: string | null;
  };
  milestones: DetailMilestone[];
  workflowTemplate: string | null;
  workflowName: null;
  ruleSetId: string | null;
  graceDays: number | null;
  penaltyRatePct: string | null;
  maxPenaltyPct: string | null;
  paymentTermDays: number | null;
  latePaymentRatePct: string | null;
  totals: {
    valueVnd: string;
    eligibleVnd: string | null;
    penaltyVnd: string | null;
    paidVnd: string | null;
    heldVnd: string | null;
    rejectedVnd: string | null;
  };
  participants: {
    kind: string;
    partyId: string;
    side: "BUYER" | "SUPPLIER";
    name: string | null;
    personName: null;
    email: null;
    approvalRole: null;
    role: string | null;
  }[];
  events: EventRow[] | null;
  timeline: TimelineEntry[] | null;
  signing: FullOverview["signing"];
  lifecycle: FullOverview["lifecycle"] | null;
  amendments: FullOverview["amendments"] | null;
  notices: FullOverview["notices"] | null;
  canProposeAmendment: boolean;
  canProposeLiquidation: boolean;
  full: FullOverview | null;
}

/** Missing decision/payment/identity facts stay null; signed execution facts take priority. */
export function detailOf(
  source: ContractOverview["source"],
  terms: Contract | null,
  cycle?: ContractLifecycleView,
): ContractOverview {
  const { contract, milestones } = source;
  const scored = milestones.some(({ evaluation }) => !!evaluation);
  const totals = {
    eligible: 0n,
    penalty: 0n,
    paid: 0n,
    held: 0n,
    rejected: 0n,
  };
  let paidKnown = false;
  for (const row of milestones) {
    if (row.payment) {
      paidKnown = true;
      totals.paid += BigInt(row.payment.amountVnd);
    }
    if (!row.evaluation) continue;
    const { decision, amounts } = row.evaluation;
    if (decision === "HOLD") totals.held += BigInt(amounts.plannedVnd);
    if (decision === "REJECT") totals.rejected += BigInt(amounts.plannedVnd);
    if (
      row.status === "ELIGIBLE_FOR_PAYMENT" ||
      row.status === "PAYMENT_REQUESTED"
    ) {
      totals.eligible += BigInt(amounts.payableVnd);
    }
    if (decision === "PENALTY") totals.penalty += BigInt(amounts.penaltyVnd);
  }
  return {
    source,
    terms,
    contract: {
      ...contract,
      status: contract.lifecycle ?? null,
      origin: null,
      openDispute: milestones.some((row) =>
        row.pending.some(
          (item) => item.kind === "DISPUTE" && item.state === "BLOCKING",
        ),
      ),
      signing: contract.binding ?? null,
      signingDate: null,
      startDate: terms?.startDate ?? null,
      endDate: cycle?.effectiveEndDate ?? terms?.endDate ?? null,
      approvalPolicy: terms?.approvalPolicy ?? null,
    },
    milestones: milestones.map((row) => ({
      ...row,
      decision: row.evaluation?.decision ?? null,
      reasonCode: row.evaluation?.reasonCode ?? null,
      payableVnd: row.evaluation?.amounts.payableVnd ?? null,
      penaltyVnd: row.evaluation?.amounts.penaltyVnd ?? null,
      completedAt: null,
      daysLate: null,
      requirements: null,
      approvalRequired: null,
      validApprovals: null,
      quorum: null,
      waitingOn: null,
    })),
    workflowTemplate: terms?.workflowTemplate ?? null,
    workflowName: null,
    ruleSetId: contract.binding?.ruleSetId ?? terms?.ruleSetId ?? null,
    graceDays: terms?.graceDays ?? null,
    penaltyRatePct: terms?.penaltyRatePct ?? null,
    maxPenaltyPct: terms?.maxPenaltyPct ?? null,
    paymentTermDays: terms?.paymentTermDays ?? null,
    latePaymentRatePct: terms?.latePaymentRatePct ?? null,
    totals: {
      valueVnd: contract.valueVnd,
      eligibleVnd: scored ? String(totals.eligible) : null,
      penaltyVnd: scored ? String(totals.penalty) : null,
      paidVnd: paidKnown ? String(totals.paid) : null,
      heldVnd: scored ? String(totals.held) : null,
      rejectedVnd: scored ? String(totals.rejected) : null,
    },
    participants: [
      {
        kind: "ORGANIZATION",
        partyId: terms?.organizationId ?? "BUYER",
        side: "BUYER",
        name: contract.buyer.name,
        personName: null,
        email: null,
        approvalRole: null,
        role: null,
      },
      {
        kind: "ORGANIZATION",
        partyId: terms?.supplierId ?? "SUPPLIER",
        side: "SUPPLIER",
        name: contract.supplier.name,
        personName: null,
        email: null,
        approvalRole: null,
        role: null,
      },
      ...(terms?.members ?? []).map((member) => ({
        kind: "PERSON",
        partyId: member.userId,
        side: member.party,
        name: null,
        personName: null,
        email: null,
        approvalRole: null,
        role: member.role ?? null,
      })),
    ],
    events: null,
    timeline: null,
    signing: null,
    lifecycle: null,
    amendments: cycle?.amendments ?? null,
    notices: null,
    canProposeAmendment: cycle?.canProposeAmendment ?? false,
    canProposeLiquidation: cycle?.canProposeLiquidation ?? false,
    full: null,
  };
}

/** Display stored facts without recomputing status, money or decision in the browser. */
export function milestoneWithDecision(
  row: DetailMilestone,
  evaluation?: Evaluation | null,
): DetailMilestone {
  return evaluation
    ? {
        ...row,
        decision: evaluation.decision,
        reasonCode: evaluation.reasonCode,
        payableVnd: evaluation.amounts.payableVnd,
        penaltyVnd: evaluation.amounts.penaltyVnd,
        completedAt: evaluation.facts.completedAt ?? null,
        daysLate: evaluation.facts.daysLate ?? null,
        approvalRequired: evaluation.facts.approvalRequired ?? null,
        validApprovals: evaluation.facts.validApprovalCount ?? null,
        quorum: evaluation.facts.quorum ?? null,
      }
    : row;
}
