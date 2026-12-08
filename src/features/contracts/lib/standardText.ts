import type { TFunction } from "i18next";
import { STANDARD_FIELDS, type StandardField } from "./standards";

/** A position as people read it: "0,10 %" or "7 ngày", in the reader's language. */
export function positionText(
  t: TFunction,
  language: string,
  field: StandardField,
  value: string | number,
) {
  const decimal = STANDARD_FIELDS[field].kind === "decimal";
  const number = new Intl.NumberFormat(language, {
    minimumFractionDigits: decimal ? 2 : 0,
    maximumFractionDigits: decimal ? 2 : 0,
  }).format(Number(value));
  return t(decimal ? "termStandards.unit.percent" : "termStandards.unit.days", {
    value: number,
  });
}
