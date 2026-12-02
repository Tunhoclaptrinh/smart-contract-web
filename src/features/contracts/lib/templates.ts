import type { ContractTemplate, ContractType } from "../types";

/** The standard rule set of each contract type (service `rule-sets.ts`), proposed on a new type. */
export const TYPE_RULE_SET: Record<ContractType, string> = {
  GOODS_SUPPLY: "R_GOODS_STD",
  SERVICES: "R_SERVICE_STD",
  SOFTWARE_IMPLEMENTATION: "R_SOFTWARE_STD",
  MAINTENANCE: "R_MAINTENANCE_STD",
};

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
): string[] {
  const used = templates
    .filter((row) => row.contractType === type && row.ruleSetId)
    .map((row) => row.ruleSetId!);
  return [...new Set([TYPE_RULE_SET[type], ...used])];
}
