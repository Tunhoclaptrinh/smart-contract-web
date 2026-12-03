import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { platform } from "@/shared/api/platform";
import type { Evaluation, EvaluationTrace, RuleSetVersion } from "./types";

export const getLatestDecision = (milestoneId: string, signal?: AbortSignal) =>
  platform.get<Evaluation>(
    `/decisions/${encodeURIComponent(milestoneId)}`,
    signal,
  );

export const getLatestDecisionTrace = (
  milestoneId: string,
  signal?: AbortSignal,
) =>
  platform.get<EvaluationTrace>(
    `/decisions/${encodeURIComponent(milestoneId)}/trace`,
    signal,
  );

export const listRuleSets = (signal?: AbortSignal) =>
  platform.get<RuleSetVersion[]>("/rule-sets", signal);

export interface Execution {
  id: string;
  code: string;
  title: string;
  valueVnd: string;
  buyer: { name: string };
  lifecycle?: "ACTIVE" | "CLOSED";
  binding?: {
    ruleSetId: string;
    ruleSetVersion: string;
    documentSha256: string;
    sealedAt: string;
  };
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
  type?: string;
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
}

export interface SignedContractPackage {
  schema: "SCW_CONTRACT_PACKAGE_V1";
  contract: {
    id: string;
    code: string;
    title: string;
    type: string;
    valueVnd: string;
    start: string;
    end: string;
    approvalPolicy: string;
    legalProfile?: string;
  };
  parties: {
    buyer: ContractPackageParty;
    supplier: ContractPackageParty;
  };
  milestones: SignedContractMilestone[];
  members: SignedContractMember[];
  document: {
    id: string;
    sha256: string;
    sealedAt: string;
  };
  signatures: {
    step: number;
    signerId: string;
    signedAt: string;
    level: "SIMULATED" | "DIGITAL";
  }[];
  ruleSet: { id: string; version: string; sha256?: string };
}

interface ContractPackageParty {
  id: string;
  name: string;
  taxCode?: string;
  approvalLimitVnd?: string;
}

interface SignedContractMilestone {
  sequence: number;
  type: string;
  due: string;
  percent: string;
  plannedVnd: string;
  requiredEvents: string[];
  approvalRoles: string[];
  graceDays?: number;
  penaltyRatePct?: string;
  maxPenaltyPct?: string;
  latePenalty?: boolean;
}

interface SignedContractMember {
  userId: string;
  side: "BUYER" | "SUPPLIER";
  duty: string;
  milestones?: number[];
  eventTypes?: string[];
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
  conditions?: PendingItem[];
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
  limit = 20,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    search,
  });
  return platform.get<Page<Execution>>(`/executions?${query}`, signal);
}

export function getExecution(id: string, signal?: AbortSignal) {
  return platform.get<{ contract: Execution; milestones: Milestone[] }>(
    `/executions/${encodeURIComponent(id)}`,
    signal,
  );
}

export function listTasks(page: number, limit = 20, signal?: AbortSignal) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  return platform.get<Page<ExecutionTask>>(`/tasks?${query}`, signal);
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
export const resolveDispute = (
  id: string,
  data: { option: "RESOLVE" | "REQUEST_INFO"; note: string },
) =>
  platform.post<ActionReceipt>(
    `/disputes/${encodeURIComponent(id)}/resolution`,
    data,
  );
export interface ExceptionWorkspace {
  requests: {
    id: string;
    eventId: string;
    reason: string;
    proposedBy: { userId: string; name: string };
    proposedAt: string;
    status: "PROPOSED" | "APPROVED" | "REJECTED";
    decidedBy: { userId: string; name: string } | null;
    decidedAt: string | null;
    decisionNote: string | null;
  }[];
  candidates: { id: string; eventType: string; documentId: string | null }[];
  canPropose: boolean;
  canDecide: boolean;
}

export const listExceptions = (id: string, signal?: AbortSignal) =>
  platform.get<ExceptionWorkspace>(
    `/milestones/${encodeURIComponent(id)}/exceptions`,
    signal,
  );

export const proposeException = (
  id: string,
  data: { eventId: string; reason: string },
) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/exceptions`,
    data,
  );
export const decideException = (
  id: string,
  data: { approve: boolean; note?: string },
) =>
  platform.post<ActionReceipt>(
    `/exceptions/${encodeURIComponent(id)}/decision`,
    data,
  );
export const importSignedContract = (data: SignedContractPackage) =>
  platform.post<ActionReceipt>("/contract-imports", data);
export const blockingConditions = (items: PendingItem[]) =>
  items.filter((item) => item.state === "BLOCKING");
export const shouldVirtualizeMilestoneTable = (count: number) => count >= 200;
export type InvoiceInput = NonNullable<EvidenceInput["invoice"]>;

export interface EvidenceRecord {
  id: string;
  eventType: string;
  fileName: string;
  sha256: string;
  submittedAt: string;
  verificationStatus: string;
  invoice?: InvoiceInput;
}

export interface MilestoneHistoryEntry {
  id: string;
  kind: string;
  at: string;
  note?: string;
}

export const executionQuery = (id: string) =>
  queryOptions({
    queryKey: ["executions", "detail", id],
    queryFn: ({ signal }) => getExecution(id, signal),
  });

export const listEvidence = (id: string, signal?: AbortSignal) =>
  platform.get<EvidenceRecord[]>(
    `/milestones/${encodeURIComponent(id)}/evidence`,
    signal,
  );

export const getMilestoneHistory = (id: string, signal?: AbortSignal) =>
  platform.get<MilestoneHistoryEntry[]>(
    `/milestones/${encodeURIComponent(id)}/history`,
    signal,
  );

export const milestoneDecisionPath = (contractId: string, sequence: number) =>
  `/contracts/${encodeURIComponent(contractId)}/milestones/${sequence}/decision`;

export const disputePath = (contractId: string, sequence: number) =>
  `/contracts/${encodeURIComponent(contractId)}/milestones/${sequence}/dispute`;

export const refreshWorkflow = async (client: QueryClient) => {
  await Promise.all(
    [
      ["execution-milestone"],
      ["executions"],
      ["milestones", "execution"],
      ["milestone-evidence"],
      ["milestone-history"],
      ["execution-tasks"],
      ["pending-tasks"],
      ["decision-latest"],
      ["decision-trace"],
      ["milestone-disputes"],
      ["milestone-exceptions"],
    ].map((queryKey) => client.invalidateQueries({ queryKey })),
  );
};

/** Optional authoring terms enrich the execution UI without changing the signed binding. */
export const getContractTerms = (id: string, signal?: AbortSignal) =>
  platform.get<import("@/features/contracts/types").Contract>(
    `/contracts/${encodeURIComponent(id)}`,
    signal,
  );

/** Evidence rows are read only when their contract tab is opened, in bounded batches. */
export async function getContractEvidence(
  milestones: Milestone[],
  signal?: AbortSignal,
) {
  const records: (EvidenceRecord & {
    milestoneId: string;
    sequence: number;
  })[] = [];
  for (let index = 0; index < milestones.length; index += 8) {
    const batch = await Promise.all(
      milestones.slice(index, index + 8).map(async (row) =>
        (await listEvidence(row.id, signal)).map((record) => ({
          ...record,
          milestoneId: row.id,
          sequence: row.sequence,
        })),
      ),
    );
    records.push(...batch.flat());
  }
  return records;
}
