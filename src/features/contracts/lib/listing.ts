import { MAX_PAGE_SIZE, type ListPage, type ListQuery } from "@scw/contracts";
import {
  CONTRACT_STATES,
  type ContractPage,
  type ContractState,
  type ContractSummary,
} from "../types";

/** The longest search the service accepts (`search`, openapi.yaml). */
const MAX_SEARCH = 200;
/** The fields `GET /contracts` sorts by (`sortBy`, openapi.yaml). */
const SORTS = [
  "contract",
  "buyer",
  "supplier",
  "valueVnd",
  "startDate",
  "updatedAt",
];

/** A known contract state (a link may carry anything in `f.status`). */
export const isState = (value: unknown): value is ContractState =>
  CONTRACT_STATES.includes(value as ContractState);

/**
 * The query string of `GET /contracts` for a table query: the shared list query of the chassis
 * (page, search, `filters` as JSON, sort), as the CodeCash list sent it.
 */
export function listParams(query: ListQuery): URLSearchParams {
  const params = new URLSearchParams();
  const search = query.search?.trim().slice(0, MAX_SEARCH);
  if (search) params.set("search", search);
  params.set("page", String(Math.max(1, query.page ?? 1)));
  params.set(
    "limit",
    String(Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 10))),
  );
  const filters = Object.fromEntries(
    Object.entries(query.filters ?? {}).filter(
      ([key, values]) =>
        values?.length && (key !== "status" || values.every(isState)),
    ),
  );
  if (Object.keys(filters).length)
    params.set("filters", JSON.stringify(filters));
  if (query.sortBy && SORTS.includes(query.sortBy)) {
    params.set("sortBy", query.sortBy);
    params.set("sortOrder", query.sortOrder ?? "asc");
  }
  return params;
}

/** The service page in the shape of the shared table, facets included. */
export function toListPage(page: ContractPage): ListPage<ContractSummary> {
  const limit = page.limit ?? page.pageSize;
  return {
    items: page.items,
    total: page.total,
    page: page.page,
    limit,
    totalPages:
      page.totalPages ?? Math.max(1, Math.ceil(page.total / (limit || 1))),
    scopeTotal: page.scopeTotal ?? page.total,
    facets: page.facets ?? {},
  };
}
