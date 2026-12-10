import { sumDecimalStrings } from "@/shared/lib/format";
import {
  CUSTOM_MILESTONE,
  type Milestone,
  type MilestoneEdit,
  type MilestoneTypeRow,
  type RemovedMilestone,
} from "../types";

/** The body `PUT /contracts/{id}/milestones` takes, in the order shown (the new numbering). */
export function toMilestoneInputs(rows: Milestone[]): MilestoneEdit[] {
  return rows.map(
    ({
      sequence,
      type,
      name,
      paymentPercent,
      dueDate,
      eventTypes,
      latePenalty,
      approval,
      evidenceNote,
    }) => ({
      // A row not saved yet is sent by its type: the service adds it.
      ...(sequence < 1 ? { type } : { sequence }),
      // Only a "Mốc khác" carries the name the drafter gave it.
      ...(type === CUSTOM_MILESTONE && { name: name.trim() }),
      paymentPercent: paymentPercent.trim(),
      dueDate,
      eventTypes,
      latePenalty,
      approval,
      evidenceNote: evidenceNote ?? "",
    }),
  );
}

/**
 * A new row of a milestone type, filled as the service fills it (name, documents, penalty), due
 * with the last milestone so the dates stay in order; the drafter sets its share and date. Its
 * sequence is a key below 1 until the service numbers it.
 */
export function newMilestone(
  type: MilestoneTypeRow,
  rows: Milestone[],
): Milestone {
  const key = Math.min(0, ...rows.map((row) => row.sequence)) - 1;
  return {
    sequence: key,
    type: type.type,
    // A "Mốc khác" starts unnamed: the drafter names it.
    name: type.type === CUSTOM_MILESTONE ? "" : type.name,
    paymentPercent: "0",
    // Priced by the service when the draft is saved.
    plannedVnd: UNPRICED,
    dueDate: rows[rows.length - 1]?.dueDate ?? "",
    eventTypes: [...type.eventTypes],
    latePenalty: type.latePenalty,
    approval: "CONTRACT",
    evidenceNote: "",
    source: "ADDED",
  };
}

/**
 * The amount of a milestone whose share changed on screen: unknown until the service prices it on
 * save (the browser never computes money), so the table says so instead of showing the old amount.
 */
export const UNPRICED = "";

/** Whether a milestone's amount is the service's for its share as shown. */
export const isPriced = (row: { plannedVnd: string }) =>
  row.plannedVnd !== UNPRICED;

/** The name a milestone shows: the drafter's for a "Mốc khác", else its type's label. */
export const milestoneLabel = (
  row: { type: string; name: string },
  label: (key: string, options: { defaultValue: string }) => string,
) =>
  row.type === CUSTOM_MILESTONE
    ? row.name
    : label(`milestoneType.${row.type}`, { defaultValue: row.name });

/**
 * How the milestones differ from the workflow: the ones added, and those of the workflow removed
 * (saved, plus `removedNow`, saved rows taken out on screen). Empty lists: as the workflow cut them.
 */
export function deviationOf(
  rows: Milestone[],
  saved: RemovedMilestone[] = [],
  removedNow: Milestone[] = [],
) {
  return {
    added: rows.filter((row) => row.source === "ADDED"),
    removed: [...saved, ...removedNow.filter((row) => row.source !== "ADDED")],
  };
}

/**
 * The shares added up, exactly (hundredths, no floats), for the drafter to see before saving. The
 * service checks the split again (BR-A03: positive shares totalling 100.00).
 */
export function splitTotal(rows: Pick<Milestone, "paymentPercent">[]): string {
  return sumDecimalStrings(rows.map((row) => row.paymentPercent));
}
