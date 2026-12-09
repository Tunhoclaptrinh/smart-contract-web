/**
 * The contract service's endpoints, one typed function each, on the shared `platform` client.
 *
 * Where the contract screens keep their state, and why:
 * - Server data (contracts, templates, settings) goes through TanStack Query: it caches each answer
 *   by key, refreshes it after a write (`invalidateQueries`) and retries; copying it into a store
 *   would make two sources of truth.
 * - What a screen shows (the open tab, list filters and page) lives in the URL (`useUrlChoice`,
 *   `useListQuery`), so a link or a reload opens the same view.
 * - Who is signed in comes from the app's Redux Toolkit session (`useCurrentUser`), the one piece
 *   of global state every screen reads.
 * - An unsaved draft stays in the browser (`usePersistentDraft`) until it is created.
 */
import {
  MAX_PAGE_SIZE,
  type Entity,
  type ListPage,
  type ListQuery,
} from "@scw/contracts";
import { platform } from "@/shared/api/platform";
import { listParams, toListPage } from "./lib/listing";
import { toTemplateBody } from "./lib/templates";
import type { ApprovalTier } from "./lib/draftForm";
import type { TermStandard } from "./lib/standards";
import type {
  Contract,
  ContractPage,
  ContractSummary,
  ContractTemplate,
  ContractTerms,
  ContractTypeRow,
  EvidenceTypeRow,
  RuleSetOption,
  Workflow,
  WorkflowStage,
  DocumentRef,
  ContractComment,
  Member,
  MilestoneEdit,
  MilestoneSuggestions,
  MilestoneTypeRow,
  PageText,
  Party,
  ReviewAction,
} from "./types";

/** The contracts the caller is a member of, one page (BR-A01: a supplier only after review). */
export async function listContracts(
  query: ListQuery,
  signal?: AbortSignal,
): Promise<ListPage<ContractSummary>> {
  const page = await platform.get<ContractPage>(
    `/contracts?${listParams(query)}`,
    signal,
  );
  return toListPage(page);
}

const contractPath = (id: string) => `/contracts/${encodeURIComponent(id)}`;

/** One contract the caller may see (404 otherwise, BR-A01). */
export const getContract = (id: string) =>
  platform.get<Contract>(contractPath(id));

/**
 * Active templates; a draft starts from one (signing order, default terms). The active milestone
 * templates come along: the drafter picks one of the type's.
 */
export const listTemplates = () =>
  platform.get<{
    contractTemplates: ContractTemplate[];
    workflows: Workflow[];
  }>("/templates");

/**
 * A new draft from a template; the milestones are cut from the milestone template picked
 * (`workflowId`), else the type's default.
 */
export const createContract = (
  input: ContractTerms & {
    templateId: string;
    templateVersion: number;
    workflowId?: string;
  },
) => platform.post<Contract>("/contracts", input);

/**
 * The `If-Match` value for the version of a contract read, as the service writes its `ETag`
 * (`W/"<id>:<version>"`).
 */
export const ifMatchOf = (id: string, version: number) =>
  `W/"${id}:${version}"`;

/**
 * Edits the terms of the version the drafter read: the version goes in the body and in
 * `If-Match`, so an edit of a version someone else has moved past is refused (409
 * VERSION_CONFLICT) and a body that disagrees with its header too (412 IF_MATCH_MISMATCH).
 */
export const patchContract = (
  id: string,
  version: number,
  terms: Partial<ContractTerms> & {
    document?: DocumentRef | null;
    appendices?: DocumentRef[];
    /** Another active template for the draft, and the version read. */
    templateId?: string;
    templateVersion?: number;
    /** Another milestone template of the type: the milestones are cut again. */
    workflowId?: string;
  },
) =>
  platform.request<Contract>(contractPath(id), {
    method: "PATCH",
    headers: { "If-Match": ifMatchOf(id, version) },
    body: JSON.stringify({ ...terms, version }),
  });

/**
 * Uploads a contract file or appendix to signing (`POST /documents`, multipart, TV3), which checks
 * its type and size (BR-A11) and keeps the bytes; the draft then keeps the reference.
 */
export async function uploadContractFile(
  contractId: string,
  file: File,
  purpose: "PRIMARY" | "APPENDIX",
): Promise<DocumentRef> {
  const form = new FormData();
  form.append("file", file);
  form.append("contractId", contractId);
  form.append("purpose", purpose);
  const stored = await platform.request<{
    id: string;
    name: string;
    kind: string;
    size: number;
  }>("/documents", { method: "POST", body: form });
  return {
    id: stored.id,
    name: stored.name,
    kind: stored.kind === "DOCX" ? "DOCX" : "PDF",
    size: stored.size,
  };
}

export const putMilestones = (
  id: string,
  version: number,
  milestones: MilestoneEdit[],
) =>
  platform.put<Contract>(`${contractPath(id)}/milestones`, {
    version,
    milestones,
  });

export const putMembers = (id: string, version: number, members: Member[]) =>
  platform.put<Contract>(`${contractPath(id)}/members`, { version, members });

/**
 * A step of the review (BR-A02) on the version the member read: 409 VERSION_CONFLICT, or
 * CONFIRMATION_RESET for a confirmation of terms that changed meanwhile (BR-A08).
 */
export const transitionContract = (
  id: string,
  version: number,
  action: ReviewAction,
  reason?: string,
) =>
  platform.post<Contract>(`${contractPath(id)}/transitions`, {
    action,
    version,
    ...(reason ? { reason } : {}),
  });

/** One person a drafter may name as a member or signer (identity `GET /directory/people`). */
export interface DirectoryPerson {
  userId: string;
  name: string;
  email: string;
  role: string;
  title: string;
}

/**
 * The active people of the caller's own company, or of the supplier given, by name. Needs
 * `contracts:draft-write`; another buyer or an unknown company is 404 ORGANIZATION_NOT_FOUND.
 */
export const listPeople = (organizationId?: string) =>
  platform.get<{
    organization: { id: string; name: string; kind: string };
    items: DirectoryPerson[];
    total: number;
  }>(
    `/directory/people${organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ""}`,
  );

/** The review thread, oldest first. */
export const listComments = (id: string) =>
  platform.get<ContractComment[]>(`${contractPath(id)}/comments`);

/** A member adds to the thread while the terms are discussed (409 CONTRACT_LOCKED after). */
export const postComment = (id: string, text: string) =>
  platform.post<ContractComment>(`${contractPath(id)}/comments`, { text });

/**
 * Company names by id, for the roles that may read organizations (`organizations:read`); the
 * others see the ids the contract holds.
 */
export const listOrganizations = () =>
  platform
    .resource<
      Entity & { name?: string; code?: string; kind?: string; taxCode?: string }
    >("organizations")
    .list({ page: 1, limit: MAX_PAGE_SIZE });

/** What an administrator sets on a template (POST and PATCH /templates). */
export interface TemplateInput {
  code: string;
  name: string;
  description?: string;
  contractType: ContractTemplate["contractType"];
  approvalPolicy: ContractTemplate["approvalPolicy"];
  valueVnd: string;
  graceDays: number;
  penaltyRatePct: string;
  maxPenaltyPct: string;
  signerRoles: string;
  ruleSetId?: string;
  /** The milestone template of the type; empty: the type's default. */
  workflowId?: string;
  documentBody?: string;
  active: boolean;
}

/** Every template, retired ones too when the caller administers them (`includeInactive`). */
export const listTemplatesForAdmin = (includeInactive: boolean) =>
  platform.get<{
    contractTemplates: ContractTemplate[];
    workflows: Workflow[];
  }>(includeInactive ? "/templates?includeInactive=true" : "/templates");

/** A new shared template (system administrator). */
export const createTemplate = (input: TemplateInput) =>
  platform.post<ContractTemplate>("/templates", toTemplateBody(input));

/** An edit of a template at the version read; the code never changes. */
export const updateTemplate = (
  id: string,
  version: number,
  input: TemplateInput,
) => {
  const { code: _code, ...terms } = input;
  return platform.patch<ContractTemplate>(
    `/templates/${encodeURIComponent(id)}`,
    // An empty milestone template is sent as null: back to the type's default.
    { ...toTemplateBody(terms), workflowId: terms.workflowId || null, version },
  );
};

/** Retires a template or brings it back, at the version read (`PATCH /templates/{id}`). */
export const setTemplateActive = (
  id: string,
  version: number,
  active: boolean,
) =>
  platform.patch<ContractTemplate>(`/templates/${encodeURIComponent(id)}`, {
    active,
    version,
  });

/**
 * Hides a shared template from the caller's company's drafters, or shows it again
 * (`PUT /templates/{id}/hidden`); other companies keep it.
 */
export const setTemplateHidden = (id: string, hidden: boolean) =>
  platform.put<ContractTemplate>(
    `/templates/${encodeURIComponent(id)}/hidden`,
    { hidden },
  );

/** Where signing serves a stored file's bytes, checked against its SHA-256 (`GET /documents/{id}/content`). */
export const documentContentPath = (id: string) =>
  `/documents/${encodeURIComponent(id)}/content`;

/** One rule of a rule set, as decision stores it (`StoredRule`, values as text). */
export interface StoredRule {
  rule_id: string;
  priority: string;
  active: string;
  decision: "RELEASE" | "HOLD" | "PENALTY" | "REJECT";
  reason_code: string;
  condition_expression: string;
  penalty_amount_formula: string;
  payable_amount_formula: string;
}

/** A published rule set version: its rules per milestone type (`<id>:<milestoneType>`). */
export interface RuleSetVersion {
  id: string;
  version: string;
  status: string;
  scopes: Record<string, { rules: StoredRule[] }>;
}

/** Every rule set version decision (TV5) holds; needs `engine:read` (403 for a supplier). */
export const listRuleSets = () => platform.get<RuleSetVersion[]>("/rule-sets");

/** Contract types; the retired ones too for the administration (`includeInactive`). */
export const listContractTypes = (includeInactive = false) =>
  platform.get<{ contractTypes: ContractTypeRow[] }>(
    includeInactive
      ? "/templates/contract-types?includeInactive=true"
      : "/templates/contract-types",
  );

/** What the administrator sets on a contract type. */
export interface ContractTypeInput {
  code: string;
  name: string;
  description?: string;
  ruleSetId: string;
  ruleSetVersion?: string;
  defaultWorkflowId?: string;
  active?: boolean;
}

/** A new contract type (`contract-templates:create`). */
export const createContractType = (input: ContractTypeInput) =>
  platform.post<ContractTypeRow>("/templates/contract-types", {
    code: input.code,
    name: input.name,
    description: input.description ?? "",
    ruleSetId: input.ruleSetId,
    ...(input.ruleSetVersion ? { ruleSetVersion: input.ruleSetVersion } : {}),
    active: input.active ?? true,
  });

/** An edit of a contract type at the version read; the code never changes. */
export const updateContractType = (
  code: string,
  version: number,
  changes: Partial<Omit<ContractTypeInput, "code">>,
) =>
  platform.patch<ContractTypeRow>(
    `/templates/contract-types/${encodeURIComponent(code)}`,
    { ...changes, version },
  );

/** The rule set releases in use, with the milestone types each scores. */
export const listRuleSetOptions = () =>
  platform.get<{ ruleSets: RuleSetOption[] }>("/templates/rule-sets");

/** Every milestone template, retired ones too for the administration. */
export const listWorkflowsForAdmin = async (includeInactive: boolean) =>
  (
    await platform.get<{ workflows: Workflow[] }>(
      includeInactive ? "/templates?includeInactive=true" : "/templates",
    )
  ).workflows;

/** What the administrator sets on a milestone template. */
export interface WorkflowInput {
  id: string;
  name: string;
  description?: string;
  contractType: string;
  stages: WorkflowStage[];
  active?: boolean;
  /** The shared template a company copied this one from (kept in its history). */
  copiedFrom?: string;
}

/** A new milestone template of a type (`milestone-templates:create`). */
export const createWorkflow = (input: WorkflowInput) =>
  platform.post<Workflow>("/templates/workflows", input);

/** An edit of a milestone template at the version read; its type never changes. */
export const updateWorkflow = (
  id: string,
  version: number,
  changes: Partial<Omit<WorkflowInput, "id" | "contractType">>,
) =>
  platform.patch<Workflow>(`/templates/workflows/${encodeURIComponent(id)}`, {
    ...changes,
    version,
  });

/** The milestone types of a rule set, the retired ones too for the administration. */
export const listMilestoneTypes = (
  ruleSetId: string,
  includeInactive = false,
) =>
  platform.get<{ milestoneTypes: MilestoneTypeRow[] }>(
    `/templates/milestone-types?ruleSetId=${encodeURIComponent(ruleSetId)}${includeInactive ? "&includeInactive=true" : ""}`,
  );

export interface MilestoneTypeInput {
  type: string;
  ruleSetId: string;
  name: string;
  description?: string;
  eventTypes: string[];
  latePenalty: boolean;
  offsetDays: number;
  active?: boolean;
}

/** A new milestone type of a rule set (`milestone-templates:create`). */
export const createMilestoneType = (input: MilestoneTypeInput) =>
  platform.post<MilestoneTypeRow>("/templates/milestone-types", input);

/** An edit of a milestone type at the version read; its code and rule set never change. */
export const updateMilestoneType = (
  id: string,
  version: number,
  changes: Partial<Omit<MilestoneTypeInput, "type" | "ruleSetId">>,
) =>
  platform.patch<MilestoneTypeRow>(
    `/templates/milestone-types/${encodeURIComponent(id)}`,
    { ...changes, version },
  );

/** The document types (`GET /templates/evidence-types`); retired ones for the administration. */
export const listEvidenceTypes = (includeInactive = false) =>
  platform.get<{ evidenceTypes: EvidenceTypeRow[] }>(
    `/templates/evidence-types${includeInactive ? "?includeInactive=true" : ""}`,
  );

export interface EvidenceTypeInput {
  type: string;
  name: string;
  description?: string;
  side: Party;
  active?: boolean;
}

/** A new document type (`milestone-templates:create`). */
export const createEvidenceType = (input: EvidenceTypeInput) =>
  platform.post<EvidenceTypeRow>("/templates/evidence-types", input);

/** Renaming or retiring a document type at the version read; code and party never change. */
export const updateEvidenceType = (
  type: string,
  version: number,
  changes: Partial<Pick<EvidenceTypeInput, "name" | "description" | "active">>,
) =>
  platform.patch<EvidenceTypeRow>(
    `/templates/evidence-types/${encodeURIComponent(type)}`,
    { ...changes, version },
  );

/**
 * What the drafting form holds so far, for the typeset sample (`POST /contracts/samples`); names
 * are display text, every field optional. Milestones are the service's own (a saved draft's);
 * without them the service cuts them from the type's milestone template.
 */
export interface ContractSample {
  language: "vi" | "en";
  code?: string;
  title?: string;
  type?: string;
  workflowId?: string;
  buyer?: string;
  supplier?: string;
  valueVnd?: string;
  startDate?: string;
  endDate?: string;
  graceDays?: number;
  penaltyRatePct?: string;
  maxPenaltyPct?: string;
  approvalPolicy?: string;
  paymentTermDays?: number | null;
  latePaymentRatePct?: string | null;
  documentBody?: string;
  signers?: { party: Party; name: string }[];
  milestones?: {
    sequence: number;
    type: string;
    name: string;
    paymentPercent: string;
    plannedVnd?: string;
    dueDate?: string;
    eventTypes: string[];
    latePenalty?: boolean;
    approval?: "CONTRACT" | "NONE";
    evidenceNote?: string;
  }[];
}

/** The sample as a PDF, rendered directly by the contract service (no conversion step). */
export const renderContractSample = (input: ContractSample) =>
  platform.download("/contracts/samples", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

/**
 * The payment milestones of the company's own contract, read by a model from the text of its PDF
 * and typed from the contract type's rule set; nothing is stored (`POST /contracts/milestone-suggestions`).
 */
export const suggestMilestones = (input: {
  type?: string;
  valueVnd?: string;
  startDate?: string;
  endDate?: string;
  pages: PageText[];
}) =>
  platform.post<MilestoneSuggestions>(
    "/contracts/milestone-suggestions",
    input,
  );

/**
 * POST /contracts/{id}/deviation-review: a legal reviewer of the buyer (not the drafter)
 * approves the terms beyond the company's standard terms, so the draft may go to signing, or
 * rejects them with a reason.
 */
export const reviewDeviation = (
  id: string,
  version: number,
  decision: "APPROVE" | "REJECT",
  note?: string,
) =>
  platform.post<Contract>(
    `/contracts/${encodeURIComponent(id)}/deviation-review`,
    { version, decision, ...(note?.trim() ? { note: note.trim() } : {}) },
  );

/** The catalogue kinds and templates whose history the administration reads. */
export type HistoryKind =
  | "templates"
  | "contract-types"
  | "milestone-types"
  | "evidence-types"
  | "workflows"
  | "approval-tiers"
  | "term-standards";

/** One field a write changed, before and after (null when it had none). */
export interface HistoryChange {
  field: string;
  before: unknown;
  after: unknown;
}

/** One write to a template or catalogue row: who, when, which fields. */
export interface HistoryEntry {
  at: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  /** Null for a write logged before fields were kept. */
  changes: HistoryChange[] | null;
}

/** GET /templates/{id}/history or /templates/{kind}/{id}/history, newest first. */
export const getHistory = (kind: HistoryKind, id: string) =>
  platform.get<{ entries: HistoryEntry[] }>(
    kind === "templates"
      ? `/templates/${encodeURIComponent(id)}/history`
      : kind === "approval-tiers" || kind === "term-standards"
        ? // A contract type's own playbook: its row id is `<owner>:<type>`.
          `/templates/${kind}/history${id.includes(":") ? `?type=${encodeURIComponent(id.split(":")[1])}` : ""}`
        : `/templates/${kind}/${encodeURIComponent(id)}/history`,
  );

/**
 * Deletes a template or catalogue row made by mistake. The service refuses a Data Pack row
 * (409 SEED_NOT_DELETABLE) or one still used (409 STILL_IN_USE, WORKFLOW_IS_DEFAULT): retire it.
 */
export const deleteRow = (
  kind: Exclude<
    HistoryKind,
    "contract-types" | "approval-tiers" | "term-standards"
  >,
  id: string,
) =>
  platform.delete<void>(
    kind === "templates"
      ? `/templates/${encodeURIComponent(id)}`
      : `/templates/${kind}/${encodeURIComponent(id)}`,
  );

/**
 * A company setting (approval tiers, standard terms): the caller's company row, or the platform's
 * while the company has none (`inherited`, `version` 0: the first save creates the company row).
 */
interface CompanySetting {
  /** "DEFAULT" for the platform's row, else the company's code. */
  id: string;
  version: number;
  updatedAt: string | null;
  /** The company has no row of its own yet: it uses the platform's. */
  inherited?: boolean;
}

/** The approval tiers by contract value, with the version an edit sends back. */
export interface ApprovalTiers extends CompanySetting {
  tiers: ApprovalTier[];
  /** The platform's tiers, sent to a company so it sees what a reset returns to. */
  default?: ApprovalTier[];
}

/** GET /templates/approval-tiers: any signed-in user, the tiers of their own company. */
export const getApprovalTiers = () =>
  platform.get<ApprovalTiers>("/templates/approval-tiers");

/** PUT /templates/approval-tiers (`contract-templates:update`): the whole list, at the version read. */
export const setApprovalTiers = (tiers: ApprovalTier[], version: number) =>
  platform.put<ApprovalTiers>("/templates/approval-tiers", { tiers, version });

/** DELETE /templates/approval-tiers: the company goes back to the platform's tiers. */
export const resetApprovalTiers = () =>
  platform.delete<ApprovalTiers>("/templates/approval-tiers");

/** The company's standard terms (playbook), with the version an edit sends back. */
export interface TermStandards extends CompanySetting {
  standards: TermStandard[];
  default?: TermStandard[];
  /** The contract type read; null for the general playbook. */
  type?: string | null;
  /** The contract types with a playbook of their own. */
  customTypes?: string[];
}

/** `/templates/term-standards`, for one contract type when given (else the general one). */
const termStandardsPath = (type?: string) =>
  type
    ? `/templates/term-standards?type=${encodeURIComponent(type)}`
    : "/templates/term-standards";

/** GET /templates/term-standards (`contract-templates:read`). */
export const getTermStandards = (type?: string) =>
  platform.get<TermStandards>(termStandardsPath(type));

/** PUT /templates/term-standards (`contract-templates:update`): the whole set, at the version read. */
export const setTermStandards = (
  standards: TermStandard[],
  version: number,
  type?: string,
) =>
  platform.put<TermStandards>(termStandardsPath(type), {
    standards,
    version,
  });

/** DELETE /templates/term-standards: back to the playbook above (the general one, the platform's). */
export const resetTermStandards = (type?: string) =>
  platform.delete<TermStandards>(termStandardsPath(type));
