import {
  MAX_PAGE_SIZE,
  type Entity,
  type ListPage,
  type ListQuery,
} from "@scw/contracts";
import { platform } from "@/shared/api/platform";
import { listParams, toListPage } from "./lib/listing";
import type {
  Contract,
  ContractPage,
  ContractSummary,
  ContractTemplate,
  ContractTerms,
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
  terms: Partial<ContractTerms>,
) => platform.patch<Contract>(contractPath(id), { ...terms, version });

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
