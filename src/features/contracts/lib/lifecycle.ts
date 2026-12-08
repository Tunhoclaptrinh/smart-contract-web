import type { Contract, ContractState, Party } from "../types";

/** The stages a contract goes through before it runs (CodeCash's contract lifecycle steps). */
export const STAGES = [
  "DRAFTED",
  "REVIEW",
  "AGREED",
  "SIGNED",
  "ACTIVE",
] as const;
export type Stage = (typeof STAGES)[number];
export type StageState = "DONE" | "CURRENT" | "PENDING";

/** How far each state has gone: the index of its current stage in `STAGES`. */
const REACHED: Record<ContractState, number> = {
  DRAFT: 0,
  CHANGES_REQUESTED: 0,
  IN_REVIEW: 1,
  AGREED: 3,
  SIGNING: 3,
  ACTIVE: 4,
  CANCELLED: 0,
};

export interface StageRow {
  stage: Stage;
  state: StageState;
  /** When the stage was done, when the contract records it. */
  at?: string;
}

/** The latest confirmation of the version shown: when the parties agreed. */
const agreedAt = (contract: Contract) =>
  contract.confirmations
    .filter((item) => item.contractVersion === contract.version)
    .map((item) => item.confirmedAt)
    .sort()
    .at(-1);

/**
 * Each stage done, current or ahead, from the contract's state and the dates it keeps. An active
 * contract has every stage done; a cancelled one stops where it was drafted.
 */
export function lifecycleOf(contract: Contract): StageRow[] {
  const reached = REACHED[contract.state];
  const at: Partial<Record<Stage, string | undefined>> = {
    DRAFTED: contract.createdAt,
    AGREED: reached >= 3 ? agreedAt(contract) : undefined,
    ACTIVE: contract.activatedAt ?? undefined,
    SIGNED: contract.activatedAt ?? undefined,
  };
  return STAGES.map((stage, index) => ({
    stage,
    state:
      index < reached || (contract.state === "ACTIVE" && index === reached)
        ? "DONE"
        : index === reached
          ? "CURRENT"
          : "PENDING",
    ...(at[stage] ? { at: at[stage] } : {}),
  }));
}

export type HistoryEntry =
  | { kind: "CREATED"; at: string }
  | { kind: "CHANGES_REQUESTED"; at: string; reason: string; userId: string }
  | {
      kind: "CONFIRMED";
      at: string;
      party: Party;
      userId: string;
      version: number;
    }
  | { kind: "ACTIVATED"; at: string }
  | {
      kind: "DEVIATION_APPROVED" | "DEVIATION_REJECTED";
      at: string;
      userId: string;
      /** The reviewer's name as recorded: they need not be in the drafter's directory. */
      name: string;
      role: string;
      note: string | null;
    };

/**
 * What happened to the contract that it records, newest first: drafted, the supplier's change
 * request, each party's confirmation, legal's decisions on deviations from the playbook (the
 * buyer's only), activation. Steps without a date (sending, cancelling) are
 * told by the state and the notices instead.
 */
export function historyOf(contract: Contract): HistoryEntry[] {
  const entries: HistoryEntry[] = [
    { kind: "CREATED", at: contract.createdAt },
    ...contract.confirmations.map((item): HistoryEntry => ({
      kind: "CONFIRMED",
      at: item.confirmedAt,
      party: item.party,
      userId: item.userId,
      version: item.contractVersion,
    })),
  ];
  if (contract.changeRequest)
    entries.push({
      kind: "CHANGES_REQUESTED",
      at: contract.changeRequest.requestedAt,
      reason: contract.changeRequest.reason,
      userId: contract.changeRequest.userId,
    });
  for (const review of contract.deviationReviews ?? [])
    entries.push({
      kind:
        review.decision === "APPROVED"
          ? "DEVIATION_APPROVED"
          : "DEVIATION_REJECTED",
      at: review.at,
      userId: review.userId,
      name: review.name,
      role: review.role,
      note: review.note,
    });
  if (contract.activatedAt)
    entries.push({ kind: "ACTIVATED", at: contract.activatedAt });
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}
