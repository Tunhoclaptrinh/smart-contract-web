import { suggestMilestones } from "../api";
import {
  CUSTOM_MILESTONE,
  type Milestone,
  type MilestoneSuggestion,
  type MilestoneSuggestions,
  type MilestoneTypeRow,
} from "../types";
import { newMilestone, UNPRICED } from "./milestones";
import { readPdfText } from "./pdf-text";

/** A contract file and what was read from it. */
export interface ContractReading {
  file: File;
  result: MilestoneSuggestions;
  /**
   * The contract type the milestones were typed with when the drafter's type was sent (step 2);
   * left out, they were typed with the type read (`result.terms.contractType`).
   */
  type?: string;
}

/** The PDF had no text to read: a scan, or an image of a contract. */
export class NoText extends Error {}

/** Words every company name carries ("Công ty TNHH …"), left out when names are compared. */
const LEGAL_FORMS = [
  "cong ty",
  "trach nhiem huu han",
  "tnhh",
  "co phan",
  "mot thanh vien",
  "hai thanh vien",
  "mtv",
  "jsc",
  "ltd",
  "co",
  "company",
  "limited",
  "joint stock",
  "cp",
];

/** A company name as compared: no accents, case, punctuation or legal form. */
export const nameKey = (name: string) => {
  let key = ` ${name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")} `;
  for (const form of LEGAL_FORMS) key = key.replaceAll(` ${form} `, " ");
  return key.replace(/\s+/g, " ").trim();
};

/**
 * The supplier the contract names, among the organisations the drafter may pick: the one whose
 * name is the same once accents, case and the legal form are left out, else the only one whose
 * name contains it or is contained in it. None or several: the drafter picks by hand.
 */
export function matchSupplier(
  name: string | null,
  suppliers: { id: string; name: string }[],
): string | null {
  const key = name ? nameKey(name) : "";
  if (key.length < 3) return null;
  const keyed = suppliers.map((row) => ({
    id: row.id,
    key: nameKey(row.name),
  }));
  const same = keyed.filter((row) => row.key === key);
  if (same.length === 1) return same[0].id;
  if (same.length > 1) return null;
  const near = keyed.filter(
    (row) =>
      row.key.length >= 3 && (row.key.includes(key) || key.includes(row.key)),
  );
  return near.length === 1 ? near[0].id : null;
}

/**
 * Reads a contract PDF in the browser and asks the service for its terms and milestones. Without
 * the draft's value and period (a draft not saved yet), the contract's own ones are used.
 */
export async function readContract(
  file: File,
  draft: {
    /** Left out, the service recognises the type from the file. */
    type?: string;
    valueVnd?: string;
    startDate?: string;
    endDate?: string;
  },
): Promise<MilestoneSuggestions> {
  const pages = await readPdfText(file);
  if (!pages.length) throw new NoText();
  return suggestMilestones({ ...draft, pages });
}

/**
 * The milestone rows of the suggestions the drafter confirmed, in the contract's order. A
 * suggestion of a type the table already has takes that row (the workflow's milestone, edited)
 * instead of removing it and adding another; the rest are built as "Thêm mốc" builds them
 * (documents and penalty from the milestone type). Each takes the contract's share and date and,
 * for a "Mốc khác", its name and what its documents must show; a row without a date keeps an empty
 * one for the drafter to fill. A type the rule set does not offer becomes "Mốc khác".
 */
export function rowsFromSuggestions(
  suggestions: MilestoneSuggestion[],
  types: MilestoneTypeRow[],
  current: Milestone[] = [],
): Milestone[] {
  const unused = current.filter((row) => row.type !== CUSTOM_MILESTONE);
  return suggestions.reduce<Milestone[]>((rows, suggestion) => {
    // A type the rule set does not offer (the drafter picked another contract type than the one
    // read) becomes "Mốc khác", keeping the contract's name for it.
    const offered = types.some((row) => row.type === suggestion.type);
    const custom = suggestion.type === CUSTOM_MILESTONE || !offered;
    const kept = custom
      ? undefined
      : unused.find((row) => row.type === suggestion.type);
    const type = types.find(
      (row) => row.type === (custom ? CUSTOM_MILESTONE : suggestion.type),
    );
    if (!kept && !type) return rows;
    if (kept) unused.splice(unused.indexOf(kept), 1);
    const row: Milestone = kept
      ? { ...kept, source: kept.source === "ADDED" ? "ADDED" : "EDITED" }
      : newMilestone(type!, [...current, ...rows]);
    return [
      ...rows,
      {
        ...row,
        name: custom ? suggestion.name : row.name,
        paymentPercent: suggestion.paymentPercent || "0",
        // A new share is priced by the service when the rows are saved.
        plannedVnd:
          (suggestion.paymentPercent || "0") === row.paymentPercent
            ? row.plannedVnd
            : UNPRICED,
        dueDate: suggestion.dueDate ?? "",
        evidenceNote: custom
          ? (suggestion.evidenceNote ?? "")
          : (row.evidenceNote ?? ""),
      },
    ];
  }, []);
}
