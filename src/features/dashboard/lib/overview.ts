import type { Decision } from "@scw/contracts";
import type { Dashboard } from "../api";

export type ContractSummary = {
  contractId: string;
  title: string;
  status: "ACTIVE" | "CLOSED" | "UNKNOWN";
  milestones: number;
  held: number | null;
  openDisputes: number | null;
  overdue: number;
  plannedVnd: string;
  paidVnd: string | null;
  payableVnd: string | null;
  heldVnd: string | null;
  nextDue: string | null;
};
export type Attention = {
  contractId: string;
  sequence: number;
  kind:
    | "OPEN_DISPUTE"
    | "OVERDUE"
    | "DUE_SOON"
    | "SEQUENCE_WARNING"
    | "LOW_CONFIDENCE";
  dueDate?: string;
  amountVnd: string;
};
export type OverviewView = {
  source: Dashboard;
  generatedAt: string;
  today: string;
  contractCount: number;
  byStatus: Partial<Record<ContractSummary["status"], number>>;
  byDecision: Partial<Record<Decision, number>> | null;
  amounts: {
    plannedVnd: string;
    paidVnd: string | null;
    payableVnd: string | null;
    heldVnd: string | null;
    penaltyVnd: string | null;
    rejectedVnd: string | null;
  };
  milestones: {
    total: number;
    paid: number | null;
    payable: number | null;
    held: number | null;
    rejected: number | null;
    overdue: number;
    dueSoon: number | null;
  };
  byMonth: {
    month: string;
    amounts: Record<Decision, string>;
    paidVnd: string;
  }[];
  holdReasons:
    { reason: string; milestones: number; amountVnd: string }[] | null;
  attention: Attention[];
  attentionCount: number;
  dueItems: NonNullable<Dashboard["execution"]>["dueItems"];
  contracts: ContractSummary[];
};

/** Read-only projections of execution data; missing financial facts remain unavailable. */
export function overviewOf(source: Dashboard): OverviewView {
  const execution = source.execution;
  const contracts = (execution?.records ?? []).map((row): ContractSummary => {
    const due =
      execution?.dueItems.filter((item) => item.contractId === row.id) ?? [];
    return {
      contractId: row.id,
      title: row.title,
      status: row.lifecycle ?? "UNKNOWN",
      milestones:
        execution?.milestoneRecords.filter((item) => item.contractId === row.id)
          .length ?? 0,
      held: null,
      openDisputes: null,
      overdue: due.filter((item) => item.state === "OVERDUE").length,
      plannedVnd: row.valueVnd,
      paidVnd: null,
      payableVnd: null,
      heldVnd: null,
      nextDue: due.find((item) => item.state === "UPCOMING")?.date ?? null,
    };
  });
  const byStatus: OverviewView["byStatus"] = {};
  for (const row of contracts)
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
  const attention = (execution?.dueItems ?? [])
    .filter((item) => item.state === "OVERDUE")
    .map((item): Attention => ({
      contractId: item.contractId,
      sequence: item.sequence,
      kind: "OVERDUE",
      dueDate: item.date,
      amountVnd: item.amountVnd,
    }));
  return {
    source,
    today: source.today,
    generatedAt: source.generatedAt,
    contractCount: execution?.contractCount ?? 0,
    byStatus,
    byDecision: null,
    amounts: {
      plannedVnd: execution?.contractValue ?? "0",
      paidVnd: null,
      payableVnd: null,
      heldVnd: null,
      penaltyVnd: null,
      rejectedVnd: null,
    },
    milestones: {
      total: execution?.milestoneCount ?? 0,
      overdue: execution?.overdue ?? 0,
      dueSoon: null,
      paid: null,
      payable: null,
      held: null,
      rejected: null,
    },
    byMonth: [],
    holdReasons: null,
    attention,
    attentionCount: attention.length,
    dueItems: execution?.dueItems ?? [],
    contracts,
  };
}
