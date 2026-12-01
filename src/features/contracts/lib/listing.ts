import { MAX_PAGE_SIZE, type ListPage, type ListQuery } from "@scw/contracts";
import {
  CONTRACT_STATES,
  type ContractPage,
  type ContractState,
  type ContractSummary,
} from "../types";

/** The longest search the service accepts (`search`, openapi.yaml). */
const MAX_SEARCH = 100;

/** A known contract state (a link may carry anything in `f.state`). */
export const isState = (value: unknown): value is ContractState =>
  CONTRACT_STATES.includes(value as ContractState);

/**
 * The query string of `GET /contracts` for a table query. The service filters one state and
 * searches the code and title; it always lists the latest change first, so sort is not sent.
 */
export function listParams(query: ListQuery): URLSearchParams {
  const params = new URLSearchParams();
  const states = (query.filters?.state ?? []).filter(isState);
  if (states.length === 1) params.set("status", states[0]);
  const search = query.search?.trim().slice(0, MAX_SEARCH);
  if (search) params.set("search", search);
  params.set("page", String(Math.max(1, query.page ?? 1)));
  params.set(
    "pageSize",
    String(Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 10))),
  );
  return params;
}

/** The service page in the shape of the shared table (no facets: the service counts none). */
export function toListPage(page: ContractPage): ListPage<ContractSummary> {
  return {
    items: page.items,
    total: page.total,
    page: page.page,
    limit: page.pageSize,
    totalPages: Math.max(1, Math.ceil(page.total / (page.pageSize || 1))),
    scopeTotal: page.total,
    facets: {},
  };
}
