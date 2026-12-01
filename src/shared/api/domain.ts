import type {
  AcceptanceRequest,
  ActivityEntry,
  ContractRow,
  ListPage,
  ListQuery,
  ApprovalView,
  ContractDraft,
  ContractList,
  ContractOverview,
  Digitization,
  DisputeView,
  Evaluation,
  EvidenceWorkspace,
  ExceptionQueueRow,
  IntegrityReport,
  MilestoneDetail,
  SmartContractView,
  SignMethod,
  SigningConfig,
  SigningOverview,
  SigningRequest,
  SlotMap,
  TaskRow,
  TimelinePoint,
  UploadFormOptions,
  VerificationResult,
  DashboardView,
  InvoiceData,
  Amendment,
  Liquidation,
  MilestoneEdit,
  ContractRule,
} from "@scw/contracts";
import { ApiError as HttpError } from "@scw/api-client";
import { ApiError } from "./client";
import { platform } from "./platform";
import { workflowCall } from "./workflow";

/** Query keys of the workflow; every write invalidates them (shared/auth/session.tsx). */
export const WORKFLOW_KEYS = [
  "anchors",
  "rule-versions",
  "extraction",
  "contract-summaries",
  "milestones",
  "pending-task-count",
  "pending-tasks",
  "activity-log",
  "dispute",
  "exceptions",
  "signing",
  "contract-view",
  "contract-draft",
  "integrity",
  "dashboard",
];

type MilestoneRef = { contractId: string; sequence: number };
type WithEvaluation<T> = T & { evaluation?: Evaluation | null };

/* ------------------------------ contracts ------------------------------ */

export const getContractList = () =>
  workflowCall<ContractList>("contracts", "getContractList", []);
/** One page of the contracts in scope (search, filters and sort are applied on the server). */
export const listContracts = (query: ListQuery) =>
  workflowCall<ListPage<ContractRow> & { organizationName: string }>(
    "contracts",
    "listContracts",
    [query],
  );
export const getContractOverview = (contractId: string) =>
  workflowCall<ContractOverview>("contracts", "getContractOverview", [
    contractId,
  ]);
export const getSmartContract = (contractId: string) =>
  workflowCall<SmartContractView>("contracts", "getSmartContract", [
    contractId,
  ]);
/** The contract's decisions with their input and seals, for `tools/verify_decision.py`. */
export const getVerificationBundle = (contractId: string) =>
  workflowCall<Record<string, unknown>>("contracts", "getVerificationBundle", [
    contractId,
  ]);
export const getMilestoneDetail = (contractId: string, sequence: number) =>
  workflowCall<MilestoneDetail>("contracts", "getMilestoneDetail", [
    contractId,
    sequence,
  ]);
export const getMilestoneTimeline = (contractId: string, sequence: number) =>
  workflowCall<TimelinePoint[]>("contracts", "getMilestoneTimeline", [
    contractId,
    sequence,
  ]);

/* -------------------------------- tasks -------------------------------- */

interface ExecutionTaskCondition {
  key: string;
  kind:
    | "EVIDENCE"
    | "APPROVAL"
    | "DISPUTE"
    | "REJECTION"
    | "UNAUTHORIZED"
    | "DATA_ISSUE"
    | "PAYMENT";
  state: "DONE" | "WAITING" | "BLOCKING";
  side: "BUYER" | "SUPPLIER";
  subject: string | null;
}

interface ExecutionTaskDto {
  id: string;
  kind: string;
  group: "MINE" | "UPCOMING" | "WAITING";
  contractId: string;
  contractTitle: string;
  milestoneId: string;
  sequence: number;
  dueDate: string | null;
  conditions: ExecutionTaskCondition[];
}

interface ExecutionTaskPageDto {
  items: ExecutionTaskDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const KNOWN_TASK_KINDS = new Set<string>([
  "SUBMIT_EVIDENCE",
  "RESUBMIT_EVIDENCE",
  "APPROVE_PAYMENT",
  "RESOLVE_DISPUTE",
  "SIGN_CONTRACT",
  "REVIEW_EXCEPTION",
  "DECIDE_EXCEPTION",
  "COMPLETE_DRAFT",
  "TRANSFER_PAYMENT",
  "FOLLOW_UP",
  "REVIEW_AMENDMENT",
  "LIQUIDATE_CONTRACT",
  "REVIEW_LIQUIDATION",
  "ACCEPTANCE_OVERDUE",
]);

function computeOverdueDays(dueDate: string | null): number {
  if (!dueDate) return 0;
  const dueMs = Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(dueMs)) return 0;
  const now = new Date();
  const todayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Math.max(0, Math.floor((todayMs - dueMs) / 86_400_000));
}

function mapExecutionTask(task: ExecutionTaskDto): TaskRow {
  const overdueDays = computeOverdueDays(task.dueDate);
  const kind = (
    KNOWN_TASK_KINDS.has(task.kind) ? task.kind : "FOLLOW_UP"
  ) as TaskRow["kind"];
  return {
    id: task.id,
    kind,
    contractId: task.contractId,
    contractTitle: task.contractTitle,
    milestoneId: task.milestoneId,
    sequence: task.sequence,
    milestoneType: null,
    dueDate: task.dueDate,
    overdueDays,
    eventTypes: [],
    roles: [],
    amountMillion: null,
    reasonCode: null,
    badge:
      overdueDays > 0
        ? "LATE_PENALTY_RISK"
        : task.group === "MINE"
          ? "YOUR_TURN"
          : "ON_TIME",
    href: `/submissions/${encodeURIComponent(task.milestoneId)}`,
    origin: "APP",
    group: task.group,
    waitingFor: null,
    waitingDays: null,
  };
}

export const getTaskInbox = async (
  query: { page?: number; limit?: number } = {},
): Promise<TaskRow[]> => {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 20),
  });
  const res = await platform.get<ExecutionTaskPageDto>(`/tasks?${params}`);
  return res.items.map(mapExecutionTask);
};

export const listTasks = async (
  query: ListQuery,
): Promise<ListPage<TaskRow & { rank: number }>> => {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 20),
  });
  const res = await platform.get<ExecutionTaskPageDto>(`/tasks?${params}`);
  return {
    items: res.items.map((item, idx) => ({
      ...mapExecutionTask(item),
      rank: (res.page - 1) * res.limit + idx + 1,
    })),
    total: res.total,
    page: res.page,
    limit: res.limit,
    totalPages: res.totalPages,
    scopeTotal: res.total,
    facets: {},
  };
};

export const getPendingTaskCount = async (): Promise<number> => {
  const res = await platform.get<ExecutionTaskPageDto>(
    "/tasks?page=1&limit=100",
  );
  return res.items.filter((item) => item.group === "MINE").length;
};

/* ------------------------------- evidence ------------------------------- */

export const getEvidenceWorkspace = (contractId?: string, sequence?: number) =>
  workflowCall<EvidenceWorkspace>("evidence", "getEvidenceWorkspace", [
    contractId,
    sequence,
  ]);
/** Uploads the file itself; the API stores it under its SHA-256 and attaches it to the milestone. */
export async function uploadEvidenceFile(
  input: MilestoneRef & {
    eventType: string;
    file: File;
    /** The invoice's own data, with an INVOICE document. */
    invoice?: InvoiceData;
  },
) {
  const body = new FormData();
  body.append("contractId", input.contractId);
  body.append("sequence", String(input.sequence));
  body.append("eventType", input.eventType);
  if (input.invoice) body.append("invoice", JSON.stringify(input.invoice));
  body.append("file", input.file);
  try {
    const result = await platform.request<{ id: string }>(
      "/evidence-documents",
      { method: "POST", body },
    );
    window.dispatchEvent(new Event("scw:workflow-changed"));
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw new ApiError(error.code);
    throw error;
  }
}
export const removeEvidenceFile = (
  input: MilestoneRef & { attachmentId: string },
) =>
  workflowCall<{ removed: boolean }>("evidence", "removeEvidenceFile", [input]);
export const submitEvidence = (input: MilestoneRef) =>
  workflowCall<WithEvaluation<{ eventIds: string[] }>>(
    "evidence",
    "submitEvidence",
    [input],
  );

/** The supplier asks the buyer to confirm the milestone; the buyer's officer may decline. */
export const requestAcceptance = (input: MilestoneRef & { note?: string }) =>
  workflowCall<AcceptanceRequest>("evidence", "requestAcceptance", [input]);
export const declineAcceptance = (input: MilestoneRef & { note: string }) =>
  workflowCall<AcceptanceRequest>("evidence", "declineAcceptance", [input]);

/* ------------------------------- approvals ------------------------------- */

export const getApprovalView = (contractId?: string, sequence?: number) =>
  workflowCall<ApprovalView>("approvals", "getApprovalView", [
    contractId,
    sequence,
  ]);
export type VoteChoice = "APPROVE" | "REJECT" | "REQUEST_INFO";
export const castVote = (
  input: MilestoneRef & { choice: VoteChoice; note?: string },
) =>
  workflowCall<WithEvaluation<{ eventIds?: string[]; noted?: boolean }>>(
    "approvals",
    "castVote",
    [input],
  );

/* ------------------------------- disputes ------------------------------- */

/* ------------------------------ liquidation ------------------------------ */

export const proposeLiquidation = (input: {
  contractId: string;
  note?: string;
}) => workflowCall<Liquidation>("liquidation", "proposeLiquidation", [input]);
export const decideLiquidation = (input: {
  contractId: string;
  choice: "ACCEPT" | "REJECT";
  note?: string;
}) => workflowCall<Liquidation>("liquidation", "decideLiquidation", [input]);
export const withdrawLiquidation = (input: { contractId: string }) =>
  workflowCall<Liquidation>("liquidation", "withdrawLiquidation", [input]);

/* ------------------------------ amendments ------------------------------ */

export const proposeAmendment = (input: {
  contractId: string;
  reason: string;
  endDate: string | null;
  dueDates: { sequence: number; dueDate: string }[];
}) => workflowCall<Amendment>("amendments", "proposeAmendment", [input]);
export const decideAmendment = (input: {
  contractId: string;
  amendmentId: string;
  choice: "ACCEPT" | "REJECT";
  note?: string;
}) => workflowCall<Amendment>("amendments", "decideAmendment", [input]);
export const withdrawAmendment = (input: {
  contractId: string;
  amendmentId: string;
}) => workflowCall<Amendment>("amendments", "withdrawAmendment", [input]);

export const getDispute = (contractId: string, sequence: number) =>
  workflowCall<DisputeView>("disputes", "getDispute", [contractId, sequence]);
export const openDispute = (input: MilestoneRef & { note: string }) =>
  workflowCall<WithEvaluation<{ eventIds: string[] }>>(
    "disputes",
    "openDispute",
    [input],
  );
export const resolveDispute = (
  input: MilestoneRef & { option: "RESOLVE" | "REQUEST_INFO"; note: string },
) =>
  workflowCall<WithEvaluation<{ eventIds?: string[]; noted?: boolean }>>(
    "disputes",
    "resolveDispute",
    [input],
  );

/* ------------------------- payment and exceptions ------------------------- */

export const retryPaymentDelivery = (paymentId: string) =>
  workflowCall<{ paymentId: string }>("payments", "retryPaymentDelivery", [
    paymentId,
  ]);
export const transferToAccounting = (input: MilestoneRef) =>
  workflowCall<{ paymentId: string }>("payments", "transferToAccounting", [
    input,
  ]);
export const listExceptionQueue = () =>
  workflowCall<ExceptionQueueRow[]>("exceptions", "listExceptionQueue", []);
export type QueueRow = ExceptionQueueRow & {
  state: "OPEN" | "PROPOSED" | "DECIDED";
};
export const listExceptions = (query: ListQuery) =>
  workflowCall<ListPage<QueueRow>>("exceptions", "listExceptions", [query]);
export const proposeException = (
  input: MilestoneRef & { eventId: string; reason: string },
) => workflowCall<{ id: string }>("exceptions", "proposeException", [input]);
export const decideException = (input: {
  exceptionId: string;
  approve: boolean;
  note?: string;
}) =>
  workflowCall<WithEvaluation<{ status: string }>>(
    "exceptions",
    "decideException",
    [input],
  );

/** Audit chain, sealed evidence and decisions re-run; `anchor` is a saved head ("seq:hash"). */
export const getDashboard = () =>
  workflowCall<DashboardView>("dashboard", "getDashboard", []);

export const verifyIntegrity = (anchor?: string) =>
  workflowCall<IntegrityReport>("integrity", "verifyIntegrity", [anchor]);

/* ------------------------------- signing ------------------------------- */

export const signingKeys = {
  config: (contractCode: string) =>
    ["signing", "config", contractCode] as const,
  overview: (contractCode: string, userId: string) =>
    ["signing", "overview", contractCode, userId] as const,
  request: (contractCode: string, stepNo: number) =>
    ["signing", "request", contractCode, stepNo] as const,
  digitization: (contractCode: string) =>
    ["signing", "digitization", contractCode] as const,
  verification: (contractCode: string) =>
    ["signing", "verification", contractCode] as const,
};

export const getSigningConfig = (contractCode: string) =>
  workflowCall<SigningConfig>("signing", "getSigningConfig", [contractCode]);
export const getDefaultSignatureSlots = (contractCode: string) =>
  workflowCall<SlotMap>("signing", "getDefaultSignatureSlots", [contractCode]);
export const saveSignatureSlots = (
  contractCode: string,
  slots: SlotMap,
  layout?: { documentSha256?: string; version?: number },
) =>
  workflowCall<SlotMap>("signing", "saveSignatureSlots", [
    contractCode,
    slots,
    layout,
  ]);
export const getSigningOverview = (contractCode: string) =>
  workflowCall<SigningOverview>("signing", "getSigningOverview", [
    contractCode,
  ]);
export const getSigningRequest = (contractCode: string, stepNo: number) =>
  workflowCall<SigningRequest | null>("signing", "getSigningRequest", [
    contractCode,
    stepNo,
  ]);
export const sendSigningRequest = (
  contractCode: string,
  stepNo: number,
  method: SignMethod,
) =>
  workflowCall<SigningRequest>("signing", "sendSigningRequest", [
    contractCode,
    stepNo,
    method,
  ]);
export const confirmSigningRequest = (contractCode: string, stepNo: number) =>
  workflowCall<SigningRequest>("signing", "confirmSigningRequest", [
    contractCode,
    stepNo,
  ]);
export const rejectSigningRequest = (contractCode: string, stepNo: number) =>
  workflowCall<SigningRequest>("signing", "rejectSigningRequest", [
    contractCode,
    stepNo,
  ]);
export const cancelSigningRequest = (contractCode: string, stepNo: number) =>
  workflowCall<SigningRequest>("signing", "cancelSigningRequest", [
    contractCode,
    stepNo,
  ]);
export const cancelSigning = (contractCode: string) =>
  workflowCall<{ cancelled: boolean }>("signing", "cancelSigning", [
    contractCode,
  ]);
export const getVerification = (contractCode: string) =>
  workflowCall<VerificationResult>("signing", "getVerification", [
    contractCode,
  ]);

/* ---------------------------- upload and digitisation ---------------------------- */

export const getContractDraft = (code?: string, fresh = false) =>
  workflowCall<ContractDraft>("drafts", "getContractDraft", [code, fresh]);
export const getUploadFormOptions = () =>
  workflowCall<UploadFormOptions>("drafts", "getUploadFormOptions", []);
export const saveContractDraft = (draft: ContractDraft) =>
  workflowCall<ContractDraft>("drafts", "saveContractDraft", [draft]);
export const getDigitization = (contractCode: string) =>
  workflowCall<Digitization>("drafts", "getDigitization", [contractCode]);
/** A person's corrections of the digitised milestones, or `reset` to the workflow's proposal. */
export const editDigitizedMilestones = (
  contractCode: string,
  input: { milestones?: MilestoneEdit[]; reset?: boolean },
) =>
  workflowCall<Digitization>("drafts", "editDigitizedMilestones", [
    contractCode,
    input,
  ]);
/** The contract's own rules from sentence templates; an empty list clears them. */
export const setContractRules = (
  contractCode: string,
  input: { rules: Array<Omit<ContractRule, "id">> },
) =>
  workflowCall<Digitization>("drafts", "setContractRules", [
    contractCode,
    input,
  ]);
export const confirmDigitization = (
  contractCode: string,
  input: { dueDate: string | null },
) =>
  workflowCall<Digitization>("drafts", "confirmDigitization", [
    contractCode,
    input,
  ]);

/* ------------------------------- activity ------------------------------- */

interface AuditEntryDto {
  id: string;
  source:
    | "identity"
    | "contract"
    | "signing"
    | "execution"
    | "decision"
    | "payment"
    | "audit";
  seq: number;
  prevHash: string;
  hash: string;
  action: string;
  resource: string;
  recordId: string;
  createdAt: string;
  requestId?: string | null;
}

interface AuditEntryPageDto {
  items: AuditEntryDto[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function categoryOfAudit(entry: AuditEntryDto): ActivityEntry["category"] {
  if (entry.source === "signing") return "SIGN";
  if (entry.action.toLowerCase().includes("approv")) return "APPROVAL";
  if (entry.action.toLowerCase().includes("disput")) return "DISPUTE";
  if (entry.action.toLowerCase().includes("evidenc")) return "EVIDENCE";
  return "SYSTEM";
}

function mapAuditEntry(entry: AuditEntryDto): ActivityEntry {
  return {
    id: entry.id,
    at: entry.createdAt,
    actor: {
      id: entry.source,
      displayName: entry.source,
      role: "SYSTEM",
    },
    category: categoryOfAudit(entry),
    action: { kind: entry.action } as unknown as ActivityEntry["action"],
    contractCode: entry.recordId,
    milestoneId: null,
    milestoneNo: null,
    origin: "APP",
    links: {
      contract: entry.resource === "contract",
      milestone: entry.resource === "milestone",
      eventId: null,
      document: null,
    },
    mine: false,
  };
}

export const listActivityEntries = async (): Promise<ActivityEntry[]> => {
  const page = await listActivity({ page: 1, limit: 20 });
  return page.items;
};

export const listActivity = async (
  query: ListQuery = {},
): Promise<
  ListPage<ActivityEntry> & { actorNames: Record<string, string> }
> => {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 20),
  });
  const source = query.filters?.source?.[0];
  if (typeof source === "string" && source) params.set("source", source);
  const res = await platform.get<AuditEntryPageDto>(`/audit-entries?${params}`);
  return {
    items: res.items.map(mapAuditEntry),
    total: res.total,
    page: res.page,
    limit: res.limit,
    totalPages: res.totalPages,
    scopeTotal: res.total,
    facets: {},
    actorNames: {},
  };
};

export const getDefaultActivityRange = () =>
  workflowCall<{ from: string; to: string }>(
    "activity",
    "getDefaultActivityRange",
    [],
  );
