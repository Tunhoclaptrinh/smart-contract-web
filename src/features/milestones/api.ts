import { platform } from "@/shared/api/platform";

export interface Execution {
  id: string;
  code: string;
  title: string;
  valueVnd: string;
  buyer: { name: string };
  supplier: { name: string };
}

export interface PendingItem {
  key: string;
  kind: string;
  state: string;
  side: string;
  subject: string | null;
}

export interface Milestone {
  id: string;
  contractId: string;
  sequence: number;
  name: string;
  status: string;
  dueDate: string | null;
  plannedVnd: string;
  pending: PendingItem[];
}

export interface EvidenceInput {
  eventType: string;
  fileName: string;
  sha256: string;
  mediaType?: string;
  invoice?: {
    symbol: string;
    number: string;
    issueDate: string;
    sellerTaxCode: string;
    buyerTaxCode: string;
    netVnd: string;
    vatRatePct: string;
    vatVnd: string;
    amountVnd: string;
  };
}

export interface ActionReceipt {
  id: string;
  milestoneId: string;
  status: string;
  mock: boolean;
}

export interface ExecutionTask {
  id: string;
  kind: string;
  group: "MINE" | "UPCOMING" | "WAITING";
  contractId: string;
  contractTitle: string;
  milestoneId: string;
  sequence: number;
  dueDate: string | null;
}

interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export function listExecutions(
  page: number,
  search: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ page: String(page), search });
  return platform.get<Page<Execution>>(`/executions?${query}`, signal);
}

export function getExecution(id: string, signal?: AbortSignal) {
  return platform.get<{ contract: Execution; milestones: Milestone[] }>(
    `/executions/${encodeURIComponent(id)}`,
    signal,
  );
}

export function listTasks(page: number, signal?: AbortSignal) {
  return platform.get<Page<ExecutionTask>>(`/tasks?page=${page}`, signal);
}

export const executionPath = (id: string) =>
  `/execution/contracts/${encodeURIComponent(id)}`;
export const milestoneActionPath = (id: string) =>
  `/submissions/${encodeURIComponent(id)}`;
export const getMilestone = (id: string, signal?: AbortSignal) =>
  platform.get<Milestone>(`/milestones/${encodeURIComponent(id)}`, signal);
export const submitEvidence = (id: string, data: EvidenceInput) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/evidence`,
    data,
  );
export const approveMilestone = (id: string, note?: string) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/approvals`,
    { note },
  );
export const rejectMilestone = (id: string, note: string) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/rejections`,
    { note },
  );
export const openDispute = (id: string, note: string) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/disputes`,
    { note },
  );
export const blockingConditions = (items: PendingItem[]) =>
  items.filter((item) => item.state === "BLOCKING");
export const shouldVirtualizeMilestoneTable = (count: number) => count >= 200;
