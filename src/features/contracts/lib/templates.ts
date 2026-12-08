import type { ContractTemplate, ContractType } from "../types";

/** The form's values as POST and PATCH /templates take them: empty optional text is left out. */
export function toTemplateBody<T extends object>(values: T) {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  ) as Partial<T>;
}

/** The rule sets a template of `type` may follow: the standard one first, then the others in use. */
export function ruleSetChoices(
  type: ContractType,
  templates: Pick<ContractTemplate, "contractType" | "ruleSetId">[],
  /** The rule set the type names (`GET /templates/contract-types`). */
  standard?: string,
): string[] {
  const used = templates
    .filter((row) => row.contractType === type && row.ruleSetId)
    .map((row) => row.ruleSetId!);
  return [...new Set([...(standard ? [standard] : []), ...used])];
}
