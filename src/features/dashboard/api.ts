import { addVnd, multiplyVndByRate, parseVnd } from "@scw/contracts";
import { auditApi } from "@/features/audit/api";
import {
  getExecution,
  listExecutions,
  type Milestone,
  type Execution,
} from "@/features/milestones/api";

const MAX_CONTRACTS = 200;
const CHART_SCALE = 1_000_000;

export type DueItem = {
  contractId: string;
  contractCode: string;
  sequence: number;
  date: string;
  amountVnd: string;
  state: "OVERDUE" | "UPCOMING" | "COMPLETED";
};

export function summarize(
  contracts: Execution[],
  milestones: Milestone[],
  today: string,
) {
  const codes = new Map(
    contracts.map((contract) => [contract.id, contract.code]),
  );
  const dueItems = milestones
    .flatMap<DueItem>((item) =>
      item.dueDate
        ? [
            {
              contractId: item.contractId,
              contractCode: codes.get(item.contractId) ?? item.contractId,
              sequence: item.sequence,
              date: item.dueDate.slice(0, 10),
              amountVnd: item.plannedVnd,
              state: [
                "COMPLETED",
                "PAID",
                "REJECTED",
                "FINAL_REJECTED",
              ].includes(item.status)
                ? "COMPLETED"
                : item.dueDate.slice(0, 10) < today
                  ? "OVERDUE"
                  : "UPCOMING",
            },
          ]
        : [],
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const months = new Map<string, string>();
  for (const item of dueItems) {
    const month = item.date.slice(0, 7);
    months.set(month, addVnd(months.get(month) ?? "0", item.amountVnd));
  }
  return {
    dueItems,
    byMonth: [...months].map(([month, amountVnd]) => ({ month, amountVnd })),
    contractCount: contracts.length,
    contractValue: addVnd(...contracts.map((contract) => contract.valueVnd)),
    milestoneCount: milestones.length,
    overdue: dueItems.filter((item) => item.state === "OVERDUE").length,
  };
}

/** Convert a ratio, never a monetary value, to the chart's numeric scale. */
export function chartShare(part: string, total: string): number {
  const denominator = parseVnd(total);
  return denominator
    ? parseInt(
        ((parseVnd(part) * BigInt(CHART_SCALE)) / denominator).toString(),
        10,
      )
    : 0;
}

export function chartTickVnd(tick: number, total: string): string {
  return multiplyVndByRate(total, (tick / CHART_SCALE).toFixed(9));
}

export async function getDashboard(
  canReadContracts: boolean,
  signal: AbortSignal,
) {
  const [overview, notifications, execution] = await Promise.all([
    auditApi.overview(),
    auditApi.notifications(1, 8),
    canReadContracts ? readExecutions(signal) : null,
  ]);
  const now = new Date();
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(now);
  return {
    today,
    generatedAt: now.toISOString(),
    execution: execution && {
      ...summarize(execution.contracts, execution.milestones, today),
      capped: execution.capped,
      records: execution.contracts,
      milestoneRecords: execution.milestones,
    },
    unread: overview.unreadNotifications,
    notifications: notifications.items,
  };
}

async function readExecutions(signal: AbortSignal) {
  const contracts: Execution[] = [];
  const milestones: Milestone[] = [];
  let total = 0;
  for (let page = 1; contracts.length < MAX_CONTRACTS; page++) {
    const result = await listExecutions(page, "", 50, signal);
    total = result.total;
    contracts.push(...result.items);
    if (!result.items.length || contracts.length >= total) break;
  }
  for (let index = 0; index < contracts.length; index += 8) {
    const batch = contracts.slice(index, index + 8);
    const details = await Promise.all(
      batch.map(({ id }) => getExecution(id, signal)),
    );
    milestones.push(...details.flatMap((result) => result.milestones));
  }
  return { contracts, milestones, capped: total > contracts.length };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
