import type { FieldIssue } from "@scw/api-client";
import { sumDecimalStrings } from "@/shared/lib/format";
import { listProblems } from "./draftForm";
import type { Milestone, MilestoneInput } from "../types";

/** The editable terms of each milestone, in the body `PUT /contracts/{id}/milestones` takes. */
export function toMilestoneInputs(rows: Milestone[]): MilestoneInput[] {
  return rows.map(
    ({
      sequence,
      paymentPercent,
      dueDate,
      eventTypes,
      latePenalty,
      approval,
    }) => ({
      sequence,
      paymentPercent: paymentPercent.trim(),
      dueDate,
      eventTypes,
      latePenalty,
      approval,
    }),
  );
}

/**
 * The shares added up, exactly (hundredths, no floats), for the drafter to see before saving. The
 * service checks the split again (BR-A03: positive shares totalling 100.00).
 */
export function splitTotal(rows: Pick<Milestone, "paymentPercent">[]): string {
  return sumDecimalStrings(rows.map((row) => row.paymentPercent));
}

export const isSplitComplete = (rows: Pick<Milestone, "paymentPercent">[]) =>
  splitTotal(rows) === "100.00";

/** The service's problems with the milestone list, by row index and field (`listProblems`). */
export const milestoneProblems = (errors: FieldIssue[]) =>
  listProblems(errors, "milestones");
