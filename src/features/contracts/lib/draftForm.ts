import dayjs, { type Dayjs } from "dayjs";
import { ApiError, type FieldIssue } from "@scw/api-client";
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
  supplierId: string;
  valueMillion: string;
  period: [Dayjs, Dayjs];
  approvalPolicy: ApprovalPolicy;
  graceDays: number;
  penaltyRatePct: string;
  maxPenaltyPct: string;
  paymentTerms: boolean;
  paymentTermDays?: number;
  latePaymentRatePct?: string;
}

/**
 * The legal profile of a contract type, as the service keeps it (P1, BR-A05): every type drafted
 * here is commerce between traders, capped at 8% by Luật Thương mại 2005, Điều 301. The screen only
 * warns early; the service decides (422 PENALTY_CAP_EXCEEDS_LEGAL_LIMIT).
 */
export const LEGAL_PENALTY_CAP = "8.00";

/** What a new draft proposes for late payment (P2, Điều 306) until the parties change it. */
export const DEFAULT_PAYMENT_TERMS = {
  paymentTermDays: 30,
  latePaymentRatePct: "10.00",
};

const DAY = "YYYY-MM-DD";

/** A decimal string in hundredths, without floats; null when it is not a decimal. */
export function toCents(value: string | undefined): bigint | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec((value ?? "").trim());
  if (!match) return null;
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
}

/** The form a new draft opens with: the template's defaults and the proposed payment terms. */
export function fromTemplate(
  template: ContractTemplate,
  start = dayjs().add(1, "month").startOf("month"),
): Partial<TermsForm> {
  return {
    templateId: template.id,
    type: template.contractType,
    valueMillion: template.valueMillion,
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
    supplierId: contract.supplierId,
    valueMillion: contract.valueMillion,
    period: [dayjs(contract.startDate), dayjs(contract.endDate)],
    approvalPolicy: contract.approvalPolicy,
    graceDays: contract.graceDays,
    penaltyRatePct: contract.penaltyRatePct,
    maxPenaltyPct: contract.maxPenaltyPct,
    paymentTerms,
    paymentTermDays: contract.paymentTermDays ?? undefined,
    latePaymentRatePct: contract.latePaymentRatePct ?? undefined,
  };
}

/** The body the service takes; payment terms switched off are sent as null (no terms). */
export function toTerms(form: TermsForm): ContractTerms {
  return {
    title: form.title.trim(),
    type: form.type,
    supplierId: form.supplierId.trim(),
    valueMillion: form.valueMillion.trim(),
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
  };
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
  const pattern = new RegExp(`^${list}(?:\\.(\\d+)(?:\\.(\\w+))?)?$`);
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
