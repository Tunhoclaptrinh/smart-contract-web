/**
 * The company's standard terms, as a contract playbook (Ironclad Playbooks, Harvey), mirrored from
 * the contract service (`contracts/standards.ts`): each term has a standard position and,
 * optionally, a fallback still accepted. A draft term that misses the standard needs review
 * (between the two) or is unacceptable (beyond the fallback). Only a warning to the buyer: the
 * review page shows the service's own `termWarnings`; drafting computes them here as the drafter
 * types, as it does the approval tiers.
 */

/** The terms a playbook sets, with the direction that favours the buyer. */
export const STANDARD_FIELDS = {
  penaltyRatePct: { op: "MIN", kind: "decimal" },
  maxPenaltyPct: { op: "MIN", kind: "decimal" },
  graceDays: { op: "MAX", kind: "days" },
  paymentTermDays: { op: "MIN", kind: "days" },
} as const;

export type StandardField = keyof typeof STANDARD_FIELDS;
export const STANDARD_FIELD_NAMES = Object.keys(
  STANDARD_FIELDS,
) as StandardField[];

export interface TermStandard {
  field: StandardField;
  standard: string;
  fallback?: string | null;
  /** Guidance for the drafter: why this position, what to do when the supplier asks for less. */
  note?: string | null;
}

export type TermVerdict = "REVIEW" | "UNACCEPTABLE";

export interface TermWarning {
  field: StandardField;
  verdict: TermVerdict;
  actual: string;
  op: "MIN" | "MAX";
  standard: string;
  fallback: string | null;
  note?: string;
}

/**
 * A legal reviewer's decision on the terms beyond the fallback, with the terms as they stood
 * (`current`, on the latest: still the same terms).
 */
export interface DeviationReview {
  decision: "APPROVED" | "REJECTED";
  userId: string;
  name: string;
  role: string;
  at: string;
  note: string | null;
  terms: { field: StandardField; actual: string }[];
  current?: boolean;
}

/** The platform's defaults, used until the service's arrive. */
export const DEFAULT_TERM_STANDARDS: TermStandard[] = [
  { field: "penaltyRatePct", standard: "0.10", fallback: "0.05" },
  { field: "maxPenaltyPct", standard: "8.00", fallback: "5.00" },
  { field: "graceDays", standard: "5", fallback: "10" },
  { field: "paymentTermDays", standard: "30", fallback: "15" },
];

const DECIMAL = /^\d{1,5}(?:\.\d{1,2})?$/;

/** A position as a whole number: hundredths of a percent, or days × 100 (null: not a number). */
export function positionOf(field: StandardField, value: string | number) {
  const text = String(value).trim();
  if (!DECIMAL.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const hundredths = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return STANDARD_FIELDS[field].kind === "decimal"
    ? hundredths
    : (hundredths / 100n) * 100n;
}

/** `a` is at least as good for the buyer as `b`; null when either is not a number. */
export function meets(
  field: StandardField,
  a: string | number,
  b: string | number,
) {
  const left = positionOf(field, a);
  const right = positionOf(field, b);
  if (left === null || right === null) return null;
  return STANDARD_FIELDS[field].op === "MIN" ? left >= right : left <= right;
}

/** A fallback stricter than its standard never applies (the service: TERM_FALLBACK_STRICTER). */
export const fallbackStricter = (row: TermStandard) =>
  !!row.fallback && meets(row.field, row.standard, row.fallback) === false;

/** The terms of a draft that miss the standard; a term left out is not compared. */
export function termWarnings(
  terms: Partial<Record<StandardField, string | number | null | undefined>>,
  standards: TermStandard[],
): TermWarning[] {
  return standards.flatMap((row) => {
    const actual = terms[row.field];
    if (actual === undefined || actual === null || actual === "") return [];
    const ok = meets(row.field, actual, row.standard);
    if (ok !== false) return [];
    const fallback = row.fallback ? row.fallback : null;
    return [
      {
        field: row.field,
        verdict:
          fallback !== null && meets(row.field, actual, fallback)
            ? "REVIEW"
            : "UNACCEPTABLE",
        actual: String(actual),
        op: STANDARD_FIELDS[row.field].op,
        standard: row.standard,
        fallback,
        ...(row.note ? { note: row.note } : {}),
      },
    ];
  });
}
