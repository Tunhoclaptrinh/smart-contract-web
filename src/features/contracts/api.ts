import type { ListPage, ListQuery } from "@scw/contracts";
import { platform } from "@/shared/api/platform";
import { listParams, toListPage } from "./lib/listing";
import type { ContractPage, ContractSummary } from "./types";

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
