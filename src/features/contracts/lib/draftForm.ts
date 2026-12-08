import dayjs, { type Dayjs } from "dayjs";
import { ApiError, type FieldIssue } from "@scw/api-client";
import { draftProblems } from "@scw/contracts";
import type {
  ApprovalPolicy,
  Contract,
  ContractTemplate,
  ContractTerms,
  ContractType,
} from "../types";

/** What the terms form holds: dates as a picked period, payment terms behind a switch. */
export interface TermsForm {
  templateId?: string;
  title: string;
  type: ContractType;
  /** The milestone template of the type; left empty, the type's default one. */
  workflowId?: string;
  supplierId: string;
  /** Whole VND, digits only. */
  valueVnd: string;
  period: [Dayjs, Dayjs];
  approvalPolicy: ApprovalPolicy;
  graceDays: number;
  penaltyRatePct: string;
  maxPenaltyPct: string;
  /** Late payment terms switched on; left out, none. */
  paymentTerms?: boolean;
  paymentTermDays?: number;
  latePaymentRatePct?: string;
  /** Who reviews the digitised terms on the buyer's side (CodeCash "Người rà soát bản số hóa"). */
  reviewerId?: string;
}

/**
 * The form while the drafter types: any field may still be empty, and the period may have only one
 * of its dates. `isCompleteTerms` tells when it has become a whole `TermsForm`.
 */
export type TermsDraft = Omit<Partial<TermsForm>, "period"> & {
  period?: [Dayjs | undefined, Dayjs | undefined];
};

/** The fields a drafter must fill before the terms are checked (CodeCash `required`). */
export const REQUIRED_TERMS = [
  "templateId",
  "type",
  "title",
  "supplierId",
  "valueVnd",
  "period",
  "approvalPolicy",
  "graceDays",
  "penaltyRatePct",
  "maxPenaltyPct",
] as const satisfies readonly (keyof TermsForm)[];

const filled = (value: unknown) =>
  value !== undefined && value !== null && String(value).trim() !== "";

/** The required fields still empty, in the form's order (a period needs both of its dates). */
export function missingTerms(draft: TermsDraft): (keyof TermsForm)[] {
  return REQUIRED_TERMS.filter((key) =>
    key === "period"
      ? !draft.period?.[0] || !draft.period?.[1]
      : !filled(draft[key]),
  );
}

/**
 * A copy of `target` with its empty fields taken from `filler`; filled ones are kept. TypeScript
 * types `Object.keys` as `string[]` on purpose (an object may carry more keys than its type), so
 * the keys are narrowed to the filler's own keys here, the one place that needs it.
 */
export function fillEmpty<T extends object>(target: T, filler: Partial<T>): T {
  const next = { ...target };
  for (const key of Object.keys(filler) as (keyof T)[]) {
    const value = filler[key];
    if (!filled(next[key]) && value !== undefined) next[key] = value;
  }
  return next;
}

/** The terms form as the page keeps it in the browser: the period as two calendar dates. */
export type StoredTerms = Omit<TermsDraft, "period"> & {
  period?: (string | null)[] | null;
};

const STRING_FIELDS = [
  "templateId",
  "title",
  "type",
  "workflowId",
  "supplierId",
  "valueVnd",
  "approvalPolicy",
  "penaltyRatePct",
  "maxPenaltyPct",
  "latePaymentRatePct",
  "reviewerId",
] as const;
const NUMBER_FIELDS = ["graceDays", "paymentTermDays"] as const;

/**
 * Whether a value read back from the browser has the stored form's shape: an object whose known
 * fields, when present, have their types. Anything else (another version of the app, a hand edit)
 * is ignored and the form opens fresh.
 */
export function isStoredTerms(value: unknown): value is StoredTerms {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const optional = (key: string, type: "string" | "number" | "boolean") =>
    record[key] === undefined ||
    record[key] === null ||
    typeof record[key] === type;
  const period = record.period;
  return (
    STRING_FIELDS.every((key) => optional(key, "string")) &&
    NUMBER_FIELDS.every((key) => optional(key, "number")) &&
    optional("paymentTerms", "boolean") &&
    (period === undefined ||
      period === null ||
      (Array.isArray(period) &&
        period.every((day) => day === null || typeof day === "string")))
  );
}

/** Whether the drafter filled every required field, so the terms can be checked and sent. */
export function isCompleteTerms(draft: TermsDraft): draft is TermsForm {
  return missingTerms(draft).length === 0;
}

/**
 * What a new draft proposes for late payment (P2, Luật Thương mại 2005, Điều 306): the same values
 * the service fills in when POST leaves both out (openapi.yaml `latePaymentRatePct`), shown so the
 * drafter sees and may change them.
 */
export const DEFAULT_PAYMENT_TERMS = {
  paymentTermDays: 30,
  latePaymentRatePct: "10.00",
};

const DAY = "YYYY-MM-DD";

/** The form a new draft opens with: the template's defaults and the proposed payment terms. */
export function fromTemplate(
  template: ContractTemplate,
  start = dayjs().add(1, "month").startOf("month"),
): Partial<TermsForm> {
  return {
    templateId: template.id,
    type: template.contractType,
    // The template's own milestone schedule, when it names one; else the type's default.
    ...(template.workflowId && { workflowId: template.workflowId }),
    valueVnd: template.valueVnd,
    period: [start, start.add(6, "month").subtract(1, "day")],
    approvalPolicy: template.approvalPolicy,
    graceDays: template.graceDays,
    penaltyRatePct: template.penaltyRatePct,
    maxPenaltyPct: template.maxPenaltyPct,
    paymentTerms: true,
    ...DEFAULT_PAYMENT_TERMS,
  };
}

/** The form of a saved draft. */
export function fromContract(contract: Contract): TermsForm {
  const paymentTerms = contract.paymentTermDays !== null;
  return {
    templateId: contract.templateId,
    title: contract.title,
    type: contract.type,
    workflowId: contract.workflowTemplate,
    supplierId: contract.supplierId ?? "",
    valueVnd: contract.valueVnd,
    period: [dayjs(contract.startDate), dayjs(contract.endDate)],
    approvalPolicy: contract.approvalPolicy,
    graceDays: contract.graceDays,
    penaltyRatePct: contract.penaltyRatePct,
    maxPenaltyPct: contract.maxPenaltyPct,
    paymentTerms,
    paymentTermDays: contract.paymentTermDays ?? undefined,
    latePaymentRatePct: contract.latePaymentRatePct ?? undefined,
    reviewerId: contract.reviewerId ?? undefined,
  };
}

/** The body the service takes; payment terms switched off are sent as null (no terms). */
export function toTerms(
  form: TermsForm,
): Required<
  Omit<ContractTerms, "signers" | "ruleSetId" | "documentBody" | "reviewerId">
> &
  Pick<ContractTerms, "reviewerId"> {
  return {
    title: form.title.trim(),
    type: form.type,
    supplierId: form.supplierId.trim(),
    valueVnd: String(form.valueVnd ?? "").trim(),
    startDate: form.period[0].format(DAY),
    endDate: form.period[1].format(DAY),
    approvalPolicy: form.approvalPolicy,
    graceDays: form.graceDays,
    penaltyRatePct: form.penaltyRatePct.trim(),
    maxPenaltyPct: form.maxPenaltyPct.trim(),
    paymentTermDays: form.paymentTerms ? (form.paymentTermDays ?? null) : null,
    latePaymentRatePct: form.paymentTerms
      ? (form.latePaymentRatePct?.trim() ?? null)
      : null,
    ...(form.reviewerId ? { reviewerId: form.reviewerId } : {}),
  };
}

/** Tax codes compared by their digits: "0312345678-001" and "0312345678001" are one company. */
export const taxKey = (code?: string | null) => (code ?? "").replace(/\D/g, "");

/** The largest contract value the service takes, whole VND (1,000 billion). */
export const MAX_CONTRACT_VND = 1_000_000_000_000n;
const VND = /^(?:0|[1-9]\d*)$/;

/** Whether a value is whole VND, above zero and within the service's limit. */
export const validVnd = (value: string) =>
  VND.test(value) && BigInt(value) > 0n && BigInt(value) <= MAX_CONTRACT_VND;

/**
 * The rules the web and the service share (`draftProblems` of @scw/contracts: dates, the penalty
 * and its legal cap, payment terms), by form field, checked before sending. The value is whole
 * VND, checked here until the shared rules take it. The service checks them all again with the
 * cap of the type's legal profile (BR-A05, P1).
 */
/**
 * Approval tiers by contract value (contract service `GET /templates/approval-tiers`, set by the
 * system administrator): above `aboveVnd`, only `policies` may be chosen; the highest tier the
 * value passes applies. The service refuses another policy (422 `approvalPolicy`
 * APPROVAL_POLICY_TOO_WEAK); shown here so the drafter sees it as they type.
 */
export interface ApprovalTier {
  aboveVnd: string;
  policies: ApprovalPolicy[];
}

/** The tiers before an administrator edits them, used until the service's arrive. */
export const DEFAULT_APPROVAL_TIERS: ApprovalTier[] = [
  {
    aboveVnd: "0",
    policies: [
      "AUTO_IF_ALL_CONDITIONS",
      "SINGLE_BUYER_APPROVAL",
      "DUAL_APPROVAL",
      "FINANCE_PLUS_OWNER",
    ],
  },
  { aboveVnd: "1000000000", policies: ["DUAL_APPROVAL", "FINANCE_PLUS_OWNER"] },
];

/** The tier a value falls in: the highest `aboveVnd` below it (none for an invalid value). */
export function tierOf(
  valueVnd: string | undefined,
  tiers: ApprovalTier[],
): ApprovalTier | undefined {
  if (!valueVnd || !/^\d+$/.test(valueVnd)) return undefined;
  const value = BigInt(valueVnd);
  return tiers
    .filter((tier) => value > BigInt(tier.aboveVnd))
    .reduce<ApprovalTier | undefined>(
      (best, tier) =>
        !best || BigInt(tier.aboveVnd) > BigInt(best.aboveVnd) ? tier : best,
      undefined,
    );
}

export function termProblems(
  form: TermsForm,
  tiers: ApprovalTier[] = DEFAULT_APPROVAL_TIERS,
): Record<string, string> {
  const terms = toTerms(form);
  // The shared rules still read the value in millions: any valid one stands in for it.
  const shared = draftProblems({ ...terms, valueMillion: "1" });
  const problems: Record<string, string> = validVnd(terms.valueVnd)
    ? {}
    : { valueVnd: "INVALID_VALUE" };
  for (const [field, code] of Object.entries(shared))
    problems[formField(field)] ??= code;
  const tier = problems.valueVnd ? undefined : tierOf(terms.valueVnd, tiers);
  if (
    tier &&
    form.approvalPolicy &&
    !tier.policies.includes(form.approvalPolicy)
  )
    problems.approvalPolicy ??= "APPROVAL_POLICY_TOO_WEAK";
  return problems;
}

/** Form field of a service field: the two dates are one period picker. */
export function formField(field: string): string {
  return field === "startDate" || field === "endDate" ? "period" : field;
}

/**
 * The service's field problems grouped by form field, first code first, so the form marks every
 * field the API refused at once (`errors[]` of a 400 or 422).
 */
export function fieldProblems(errors: FieldIssue[]): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const { field, code } of errors) problems[formField(field)] ??= code;
  return problems;
}

/**
 * The service's problems with one list of the body by row and field: `milestones.1.dueDate` is
 * the due date of the second milestone. A problem of the whole list (`signers`) is keyed `-1`, a
 * problem of a row without a field (`milestones.0`) is under `row`.
 */
export function listProblems(
  errors: FieldIssue[],
  list: string,
): Record<number, Record<string, string>> {
  const problems: Record<number, Record<string, string>> = {};
  // `members.2.duties.0.sequence` marks the duties of the third member.
  const pattern = new RegExp(`^${list}(?:\\.(\\d+)(?:\\.(\\w+)(?:\\..*)?)?)?$`);
  for (const { field, code } of errors) {
    const match = pattern.exec(field);
    if (!match) continue;
    const row = match[1] === undefined ? -1 : Number(match[1]);
    (problems[row] ??= {})[match[2] ?? "row"] ??= code;
  }
  return problems;
}

/**
 * What a failed save tells the screen: the business code for the banner, the refused fields of the
 * terms form, and every field problem for the steps that read rows from it. Anything that is not an
 * API answer (network down) is UNKNOWN with no fields.
 */
export function problemOf(error: unknown): {
  code: string;
  fields: Record<string, string>;
  issues: FieldIssue[];
} {
  if (!(error instanceof ApiError))
    return { code: "UNKNOWN", fields: {}, issues: [] };
  // A 400 carries `REQUIRED:title`; the field list says the same per field.
  return {
    code: error.code.split(":")[0],
    fields: fieldProblems(error.errors),
    issues: error.errors,
  };
}

/**
 * Sample terms for a demo (the CodeCash "fill sample" button): a goods contract of one billion
 * đồng over six months from tomorrow, at the template's usual penalty. Fills only empty fields.
 */
export const DEMO_TERMS = (title: string): Partial<TermsForm> => {
  const start = dayjs().add(1, "day").startOf("day");
  return {
    title,
    type: "GOODS_SUPPLY",
    valueVnd: "1000000000",
    period: [start, start.add(6, "month")],
    graceDays: 5,
    penaltyRatePct: "0.10",
    maxPenaltyPct: "8.00",
  };
};
