import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { ApiClient, ApiError } from "@scw/api-client";
import {
  ACCESS_TOKEN_KEY,
  platform,
  refreshAccessToken,
} from "@/shared/api/platform";
import type {
  DocumentRecord,
  SigningSessionRecord,
} from "@/features/signing/types";
import type {
  Evaluation,
  EvaluationRequestInput,
  EvaluationTrace,
  RuleSetDraftInput,
  RuleSetVersion,
} from "./types";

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

export const getEvaluationById = (evaluationId: string, signal?: AbortSignal) =>
  platform.get<Evaluation>(
    `/evaluations/${encodeURIComponent(evaluationId)}`,
    signal,
  );

export const getEvaluationTrace = (
  evaluationId: string,
  signal?: AbortSignal,
) =>
  platform.get<EvaluationTrace>(
    `/evaluations/${encodeURIComponent(evaluationId)}/trace`,
    signal,
  );

export const evaluateMilestone = (
  input: EvaluationRequestInput,
  signal?: AbortSignal,
) =>
  platform.request<Evaluation>("/evaluations", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });

export const listRuleSets = (signal?: AbortSignal) =>
  platform.get<RuleSetVersion[]>("/rule-sets", signal);

export const createRuleSet = (input: RuleSetDraftInput, signal?: AbortSignal) =>
  platform.request<RuleSetVersion>("/rule-sets", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });

export const publishRuleSet = (
  id: string,
  version: string,
  signal?: AbortSignal,
) =>
  platform.request<RuleSetVersion>(
    `/rule-sets/${encodeURIComponent(id)}/publish`,
    {
      method: "POST",
      body: JSON.stringify({ version }),
      signal,
    },
  );

export interface Execution {
  id: string;
  code: string;
  title: string;
  valueVnd: string;
  buyer: { id?: string; name: string };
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
  evaluation?: MilestoneDecision;
  payment?: {
    orderId: string;
    amountVnd: string;
    payableVnd: string;
    penaltyVnd: string;
    settledAt: string;
  };
}

export interface MilestoneDecision {
  decision: "HOLD" | "REJECT" | "RELEASE" | "PENALTY";
  reasonCode: string;
  amounts: { plannedVnd: string; penaltyVnd: string; payableVnd: string };
  persisted: boolean;
  evaluatedAt?: string;
  evaluationId?: string;
}

export interface AcceptanceWorkspace {
  requests: import("./types").AcceptanceRequest[];
  canRequest: boolean;
  canDecline: boolean;
}

export interface ContractLifecycleView {
  amendments: import("./types").Amendment[];
  liquidation: (import("./types").Liquidation & { id: string }) | null;
  effectiveEndDate: string;
  liquidatedAt: string | null;
  canProposeAmendment: boolean;
  canDecideAmendment: boolean;
  canWithdrawAmendment: boolean;
  canProposeLiquidation: boolean;
  canDecideLiquidation: boolean;
  canWithdrawLiquidation: boolean;
}

export type LifecyclePanelData = ContractLifecycleView & {
  contract: { id: string; status: string | null; endDate: string };
  milestones: Milestone[];
};

const contractLifecyclePath = (id: string) =>
  `/executions/${encodeURIComponent(id)}`;
const acceptancePath = (id: string) =>
  `/milestones/${encodeURIComponent(id)}/acceptance-requests`;
export const getContractLifecycle = (id: string, signal?: AbortSignal) =>
  platform.get<ContractLifecycleView>(
    `${contractLifecyclePath(id)}/lifecycle`,
    signal,
  );
export const getAcceptance = (id: string, signal?: AbortSignal) =>
  platform.get<AcceptanceWorkspace>(acceptancePath(id), signal);
export const requestAcceptance = (id: string, note: string) =>
  platform.post(acceptancePath(id), { note });
export const declineAcceptance = (id: string, note: string) =>
  platform.post(`${acceptancePath(id)}/decline`, { note });

export const proposeAmendment = ({
  contractId,
  ...input
}: {
  contractId: string;
  reason: string;
  endDate?: string | null;
  dueDates: { sequence: number; dueDate: string }[];
}) => platform.post(`${contractLifecyclePath(contractId)}/amendments`, input);
export const decideAmendment = ({
  contractId,
  amendmentId,
  ...input
}: {
  contractId: string;
  amendmentId: string;
  choice: "ACCEPT" | "REJECT";
  note?: string;
}) =>
  platform.post(
    `${contractLifecyclePath(contractId)}/amendments/${encodeURIComponent(amendmentId)}/decision`,
    input,
  );
export const withdrawAmendment = ({
  contractId,
  amendmentId,
}: {
  contractId: string;
  amendmentId: string;
}) =>
  platform.post(
    `${contractLifecyclePath(contractId)}/amendments/${encodeURIComponent(amendmentId)}/withdrawal`,
    {},
  );
export const proposeLiquidation = ({
  contractId,
  note,
}: {
  contractId: string;
  note?: string;
}) =>
  platform.post(`${contractLifecyclePath(contractId)}/liquidations`, { note });
export const decideLiquidation = ({
  contractId,
  liquidationId,
  ...input
}: {
  contractId: string;
  liquidationId: string;
  choice: "ACCEPT" | "REJECT";
  note?: string;
}) =>
  platform.post(
    `${contractLifecyclePath(contractId)}/liquidations/${encodeURIComponent(liquidationId)}/decision`,
    input,
  );
export const withdrawLiquidation = ({
  contractId,
  liquidationId,
}: {
  contractId: string;
  liquidationId: string;
}) =>
  platform.post(
    `${contractLifecyclePath(contractId)}/liquidations/${encodeURIComponent(liquidationId)}/withdrawal`,
    {},
  );

export const milestoneProcessing = (milestone: Milestone | undefined) =>
  milestone?.status === "PENDING_EVALUATION" ||
  milestone?.status === "PAYMENT_REQUESTED" ||
  milestone?.pending.some(
    ({ kind, state }) => kind === "EVIDENCE" && state === "WAITING",
  );

export interface EvidenceInput {
  eventType: string;
  fileName: string;
  sha256: string;
  mediaType?: string;
  documentId?: string;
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
export const getApprovalPreview = (id: string, signal?: AbortSignal) =>
  platform.get<MilestoneDecision>(
    `/milestones/${encodeURIComponent(id)}/approval-preview`,
    signal,
  );
export const getEvidencePreview = (
  id: string,
  eventTypes: string,
  signal?: AbortSignal,
) =>
  platform.get<MilestoneDecision>(
    `/milestones/${encodeURIComponent(id)}/evidence-preview?${new URLSearchParams({ eventTypes })}`,
    signal,
  );
export function uploadEvidenceDocument(
  id: string,
  eventType: string,
  file: File,
) {
  const body = new FormData();
  body.set("milestoneId", id);
  body.set("eventType", eventType);
  body.set("file", file);
  return platform.request<{
    id: string;
    name: string;
    sha256: string;
    mediaType: string;
  }>("/documents/evidence", { method: "POST", body });
}
export const downloadEvidenceDocument = (id: string) =>
  platform.download(`/documents/${encodeURIComponent(id)}/evidence-content`);
export const submitEvidence = (id: string, data: EvidenceInput) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/evidence`,
    data,
  );
export const submitEvidenceBatch = (id: string, items: EvidenceInput[]) =>
  platform.post<{ ids: string[]; milestoneId: string }>(
    `/milestones/${encodeURIComponent(id)}/evidence/batch`,
    { items },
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
export const requestApprovalInfo = (id: string, note: string) =>
  platform.post<ActionReceipt>(
    `/milestones/${encodeURIComponent(id)}/approval-info-requests`,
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
  documentId?: string;
  signedBy?: string;
  verificationReason?: string;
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
    refetchInterval: ({ state }) =>
      state.data?.milestones.some(milestoneProcessing) ? 1800 : false,
  });

// A contract may be visible in Execution while its document is restricted in Signing.
const signingRead = new ApiClient({
  baseUrl: "/api/v1",
  getToken: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  refresh: refreshAccessToken,
});

export const getExecutionSigningSession = (
  contractId: string,
  signal?: AbortSignal,
) =>
  signingRead.get<SigningSessionRecord>(
    `/signing-sessions/${encodeURIComponent(contractId)}`,
    signal,
  );

export const signedContractDocumentQuery = (
  contractId: string,
  userId: string,
) =>
  queryOptions({
    queryKey: ["execution-contract-document", userId, contractId],
    queryFn: async ({ signal }) => {
      try {
        const session = await getExecutionSigningSession(contractId, signal);
        const document = await signingRead.get<DocumentRecord>(
          `/documents/${encodeURIComponent(session.documentId)}`,
          signal,
        );
        return { session, document };
      } catch (error) {
        if (error instanceof ApiError && [403, 404].includes(error.status))
          return null;
        throw error;
      }
    },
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
export const milestoneApprovalPath = (contractId: string, sequence: number) =>
  `/approvals/${encodeURIComponent(contractId)}/${sequence}`;

export const disputePath = (contractId: string, sequence: number) =>
  `/contracts/${encodeURIComponent(contractId)}/milestones/${sequence}/dispute`;

export const refreshWorkflow = async (client: QueryClient) => {
  await Promise.all(
    [
      ["execution-milestone"],
      ["executions"],
      ["milestones", "execution"],
      ["milestone-evidence"],
      ["approval-preview"],
      ["milestone-history"],
      ["execution-tasks"],
      ["contract-lifecycle"],
      ["milestone-acceptance"],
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
