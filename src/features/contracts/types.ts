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

export const CONTRACT_TYPES = [
  "GOODS_SUPPLY",
  "SERVICES",
  "SOFTWARE_IMPLEMENTATION",
  "MAINTENANCE",
] as const;
export type ContractType = (typeof CONTRACT_TYPES)[number];

export const APPROVAL_POLICIES = [
  "AUTO_IF_ALL_CONDITIONS",
  "SINGLE_BUYER_APPROVAL",
  "DUAL_APPROVAL",
  "FINANCE_PLUS_OWNER",
] as const;
export type ApprovalPolicy = (typeof APPROVAL_POLICIES)[number];

export type Party = "BUYER" | "SUPPLIER";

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
  valueMillion: string;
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
