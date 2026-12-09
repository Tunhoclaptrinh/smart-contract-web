import { isVndString } from "@scw/contracts";
import type { ContractSample } from "../api";
import type { Contract, Milestone, Signer } from "../types";

export type SampleInput = Omit<ContractSample, "language">;

const DECIMAL = /^\d{1,7}(?:[.,]\d{1,2})?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (value?: string | null) => value?.trim() || undefined;

/**
 * What the sample shows of a draft. As a partial preview, a field the drafter has not
 * finished (or not written in its shape yet) is left out, and the document shows its placeholder
 * instead of the request being refused.
 */
export function sampleInput(input: SampleInput): SampleInput {
  const valid = <T>(value: T | undefined | null, ok: (v: T) => boolean) =>
    value !== undefined && value !== null && ok(value) ? value : undefined;
  const period =
    input.startDate &&
    input.endDate &&
    ISO_DATE.test(input.startDate) &&
    ISO_DATE.test(input.endDate);
  return {
    ...input,
    code: text(input.code),
    title: text(input.title),
    buyer: text(input.buyer),
    supplier: text(input.supplier),
    documentBody: text(input.documentBody),
    valueVnd: valid(input.valueVnd, isVndString),
    startDate: period ? input.startDate : undefined,
    endDate: period ? input.endDate : undefined,
    graceDays: valid(
      input.graceDays,
      (v) => Number.isInteger(v) && v >= 0 && v <= 60,
    ),
    penaltyRatePct: valid(input.penaltyRatePct, (v) => DECIMAL.test(v)),
    maxPenaltyPct: valid(input.maxPenaltyPct, (v) => DECIMAL.test(v)),
    paymentTermDays: valid(
      input.paymentTermDays,
      (v) => Number.isInteger(v) && v >= 1 && v <= 180,
    ),
    latePaymentRatePct: valid(input.latePaymentRatePct, (v) => DECIMAL.test(v)),
  };
}

/**
 * The milestones as the service holds them, for the sample's Article 4 table, numbered by their
 * place: a row added on screen has a key below 1 until saved, which the sample refuses.
 */
export const sampleMilestones = (rows: Milestone[]) =>
  rows.map((row, index) => ({
    sequence: index + 1,
    type: row.type,
    name: row.name,
    paymentPercent: row.paymentPercent,
    plannedVnd: row.plannedVnd || undefined,
    dueDate: ISO_DATE.test(row.dueDate) ? row.dueDate : undefined,
    eventTypes: row.eventTypes ?? [],
    latePenalty: row.latePenalty,
    approval: row.approval,
    evidenceNote: row.evidenceNote?.trim() || undefined,
  }));

/** Signers in their order, by the name the directory knows (the id when it does not). */
export const sampleSigners = (
  signers: Signer[],
  nameOf: (userId: string) => string | undefined,
) =>
  signers
    .filter((signer) => signer.userId)
    .map((signer) => ({
      party: signer.party,
      name: nameOf(signer.userId) ?? signer.userId,
    }));

/**
 * A saved draft as the sample shows it, with `rows` in place of its milestones when given;
 * `supplierName` names the supplier when the draft has no stored name.
 */
export const contractSample = (
  contract: Contract,
  nameOf: (userId: string) => string | undefined,
  rows: Milestone[] = contract.milestones,
  supplierName?: string,
): SampleInput =>
  sampleInput({
    code: contract.code,
    title: contract.title,
    type: contract.type,
    workflowId: contract.workflowTemplate,
    buyer: contract.buyerName ?? undefined,
    supplier:
      contract.supplierName ?? supplierName ?? contract.supplierId ?? undefined,
    valueVnd: contract.valueVnd,
    startDate: contract.startDate,
    endDate: contract.endDate,
    graceDays: contract.graceDays,
    penaltyRatePct: contract.penaltyRatePct,
    maxPenaltyPct: contract.maxPenaltyPct,
    approvalPolicy: contract.approvalPolicy,
    paymentTermDays: contract.paymentTermDays,
    latePaymentRatePct: contract.latePaymentRatePct,
    documentBody: contract.documentBody,
    signers: sampleSigners(contract.signers, nameOf),
    milestones: sampleMilestones(rows),
  });
