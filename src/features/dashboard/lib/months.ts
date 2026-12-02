export interface MonthAmount {
  month: string;
  amountVnd: string;
}

/** Months with no due milestone become zero columns between the first and the last month. */
export function fillMonths(months: MonthAmount[]): MonthAmount[] {
  if (months.length < 2) return months;
  const byKey = new Map(months.map((m) => [m.month, m]));
  const out: MonthAmount[] = [];
  let [year, month] = months[0].month.split("-").map(Number);
  const last = months[months.length - 1].month;
  for (let guard = 0; guard < 240; guard++) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    out.push(byKey.get(key) ?? { month: key, amountVnd: "0" });
    if (key >= last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

import type { Decision } from "@scw/contracts";
import type { OverviewView as DashboardView } from "./overview";

const DECISIONS: Decision[] = ["RELEASE", "PENALTY", "HOLD", "REJECT"];

/** Months with no due milestone become zero columns between the first and the last month. */
export function fillDecisionMonths(
  months: DashboardView["byMonth"],
): DashboardView["byMonth"] {
  if (months.length < 2) return months;
  const byKey = new Map(months.map((m) => [m.month, m]));
  const zero = Object.fromEntries(DECISIONS.map((d) => [d, "0"])) as Record<
    Decision,
    string
  >;
  const out: DashboardView["byMonth"] = [];
  let [year, month] = months[0].month.split("-").map(Number);
  const last = months[months.length - 1].month;
  for (let guard = 0; guard < 240; guard++) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    out.push(byKey.get(key) ?? { month: key, amounts: zero, paidVnd: "0" });
    if (key >= last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}
