import type { TFunction } from "i18next";
import type { Decision } from "@scw/contracts";
import type { OverviewView as DashboardView } from "./overview";

const DECISIONS: Decision[] = ["RELEASE", "PENALTY", "HOLD", "REJECT"];

export interface ReportRow {
  section: string;
  item: string;
  value: string | number | null;
  unit: string;
}

/**
 * The overview's figures as rows for a spreadsheet: totals, months, hold reasons, statuses,
 * decisions, attention items and the contracts holding money. Amounts stay the exact decimal
 * strings the API sent (never converted to floats), in whole VND.
 */
export function reportRows(
  data: DashboardView,
  t: TFunction,
  td: TFunction,
): ReportRow[] {
  const currency = "VND";
  const section = (key: string) => t(`report.sections.${key}`);
  const rows: ReportRow[] = [];
  const add = (
    key: string,
    item: string,
    value: string | number | null,
    unit = "",
  ) => rows.push({ section: section(key), item, value, unit });

  add("totals", t("report.items.contracts"), data.contractCount);
  add("totals", t("report.items.milestones"), data.milestones.total);
  add("totals", t("report.items.planned"), data.amounts.plannedVnd, currency);
  for (const key of ["paid", "payable", "penalty", "held", "rejected"] as const)
    add(
      "totals",
      t(`money.parts.${key}`),
      data.amounts[`${key}Vnd` as const],
      currency,
    );
  add("totals", t("report.items.overdue"), data.milestones.overdue);
  add("totals", t("report.items.dueSoon"), data.milestones.dueSoon);

  for (const month of data.byMonth) {
    for (const decision of DECISIONS)
      add(
        "months",
        `${month.month} · ${td(`decision.${decision}`)}`,
        month.amounts[decision],
        currency,
      );
    add(
      "months",
      `${month.month} · ${t("months.paid")}`,
      month.paidVnd,
      currency,
    );
  }
  for (const reason of data.holdReasons ?? []) {
    add("reasons", td(`reason.${reason.reason}`), reason.amountVnd, currency);
    add(
      "reasons",
      `${td(`reason.${reason.reason}`)} · ${t("report.items.milestones")}`,
      reason.milestones,
    );
  }
  for (const [status, count] of Object.entries(data.byStatus))
    add("status", td(`contractStatus.${status}`), count ?? 0);
  for (const decision of DECISIONS)
    add(
      "decisions",
      td(`decision.${decision}`),
      data.byDecision?.[decision] ?? null,
    );
  for (const item of data.attention)
    add(
      "attention",
      `${item.contractId} · ${td("milestoneNo", { no: item.sequence })} · ${t(`attention.kind.${item.kind}`)}`,
      item.amountVnd,
      currency,
    );
  for (const contract of data.contracts)
    add(
      "contracts",
      `${contract.contractId} · ${contract.title}`,
      contract.heldVnd,
      currency,
    );
  return rows;
}
