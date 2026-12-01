import type { Side } from "@scw/contracts";

/**
 * Shapes of the contract service (`../btl-backend-contract/service/openapi.yaml`). Money and
 * percentages are decimal strings, never floats; dates are ISO `YYYY-MM-DD`.
 */

export const CONTRACT_STATES = [
  "DRAFT",
  "IN_REVIEW",
  "CHANGES_REQUESTED",
  "AGREED",
  "SIGNING",
  "ACTIVE",
  "CANCELLED",
] as const;
export type ContractState = (typeof CONTRACT_STATES)[number];

export type ContractType =
  "GOODS_SUPPLY" | "SERVICES" | "SOFTWARE_IMPLEMENTATION" | "MAINTENANCE";

/** A party of the contract: the buyer's company or the supplier's. */
export type Party = Side;

/** One row of `GET /contracts`. */
export interface ContractSummary {
  id: string;
  code: string;
  title: string;
  state: ContractState;
  type: ContractType;
  /** The buyer organization. */
  organizationId: string;
  supplierId: string;
  /** Whole VND, e.g. "1250500000" (money-vnd.v1). */
  valueVnd: string;
  startDate: string;
  endDate: string;
  version: number;
  updatedAt: string;
}

/** One page of `GET /contracts`, as the service sends it. */
export interface ContractPage {
  items: ContractSummary[];
  total: number;
  page: number;
  pageSize: number;
}
