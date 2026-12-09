import { executionPath } from "@/features/milestones/api";
import type { ContractSummary } from "../types";

export function contractOpenPath({
  id,
  state,
}: Pick<ContractSummary, "id" | "state">) {
  return state === "ACTIVE"
    ? executionPath(id)
    : `/contracts/${encodeURIComponent(id)}`;
}
