import {
  MAX_PAGE_SIZE,
  type Entity,
  type ListPage,
  type ListQuery,
} from "@scw/contracts";
import { platform } from "@/shared/api/platform";
import { listParams, toListPage } from "./lib/listing";
import { toTemplateBody } from "./lib/templates";
import type {
  Contract,
  ContractPage,
  ContractSummary,
  ContractTemplate,
  ContractTerms,
  DocumentRef,
  ContractComment,
  Member,
  MilestoneInput,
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

/** Active templates; a draft starts from one (signing order, default terms). */
export const listTemplates = () =>
  platform.get<{ contractTemplates: ContractTemplate[] }>("/templates");

/** A new draft from a template; the milestones are cut from the type's workflow. */
export const createContract = (
  input: ContractTerms & { templateId: string; templateVersion: number },
) => platform.post<Contract>("/contracts", input);

/** Edits the terms of the version the drafter read (409 VERSION_CONFLICT otherwise). */
export const patchContract = (
  id: string,
  version: number,
  terms: Partial<ContractTerms> & {
    document?: DocumentRef | null;
    appendices?: DocumentRef[];
    /** Another active template for the draft, and the version read (CodeCash let it switch). */
    templateId?: string;
    templateVersion?: number;
  },
) => platform.patch<Contract>(contractPath(id), { ...terms, version });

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
  milestones: MilestoneInput[],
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
    .resource<Entity & { name?: string; kind?: string }>("organizations")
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
  documentBody?: string;
  active: boolean;
}

/** Every template, retired ones too when the caller administers them (`includeInactive`). */
export const listTemplatesForAdmin = (includeInactive: boolean) =>
  platform.get<{ contractTemplates: ContractTemplate[] }>(
    includeInactive ? "/templates?includeInactive=true" : "/templates",
  );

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
    { ...toTemplateBody(terms), version },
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

/** Where signing serves a stored file's bytes, checked against its SHA-256 (`GET /documents/{id}/content`). */
export const documentContentPath = (id: string) =>
  `/documents/${encodeURIComponent(id)}/content`;
