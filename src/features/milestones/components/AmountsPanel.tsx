import type { ReactNode } from "react";
import { formatMoney } from "@/shared/lib/format";
import { UnavailablePanel } from "./UnavailablePanel";
import { ExecutionAmounts } from "./ExecutionAmounts";
import type { Milestone } from "../api";
import { Collapse, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type { Evaluation, EvaluationTrace } from "../types";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { InfoGrid, SideSection } from "@/shared/ui/SidePanel";
import styles from "./MilestoneDecision.module.css";

/** Deadline, completion and lateness behind the amounts; the calculation is folded away. */
function AmountsPanelAvailable({
  evaluation,
  trace,
}: {
  evaluation: Evaluation;
  trace: EvaluationTrace;
}) {
  const { t } = useTranslation("milestones");
  const vars = trace.variables;
  const unknown = t("liveDecision.missingValue");
  const value = (name: string) =>
    typeof vars[name] === "string" ? vars[name] : unknown;
  const due = typeof vars.due_date === "string" ? vars.due_date : null;
  const late = evaluation.facts.daysLate;
  return (
    <SideSection title={t("decisionLite.amounts.title")}>
      <InfoGrid
        items={[
          {
            key: "due",
            label: t("decision.amounts.deadline"),
            value: due
              ? t("decision.amounts.deadlineValue", {
                  due: formatDate(due),
                  grace: value("grace_period_days"),
                  deadline: unknown,
                })
              : unknown,
          },
          {
            key: "completed",
            label: t("decision.amounts.completed"),
            value:
              evaluation.facts.completedAt === undefined
                ? unknown
                : evaluation.facts.completedAt
                  ? formatDateTime(evaluation.facts.completedAt)
                  : t("decision.amounts.notCompleted"),
          },
          {
            key: "late",
            label: t("decision.amounts.lateDays"),
            value:
              late !== undefined
                ? t("decision.amounts.lateDaysValue", { count: late })
                : unknown,
          },
          ...(vars.late_penalty_applicable !== false
            ? [
                {
                  key: "rate",
                  label: t("decision.amounts.rate"),
                  value: t("decision.amounts.rateValue", {
                    rate: value("penalty_rate_pct_per_day"),
                  }),
                },
                // The worked formula, so the penalty never has to be inferred from the cap.
                ...(late !== undefined && late > 0
                  ? [
                      {
                        key: "formula",
                        label: t("decision.amounts.formula"),
                        value: t("decision.amounts.formulaValue", {
                          rate: value("penalty_rate_pct_per_day"),
                          count: late,
                          planned: formatMoney(
                            evaluation.amounts.plannedVnd,
                            "full",
                          ),
                          penalty: trace.penalty?.exact ?? unknown,
                        }),
                      },
                    ]
                  : []),
                {
                  key: "cap",
                  label: t("decision.amounts.cap", {
                    cap: value("max_penalty_pct"),
                  }),
                  value: unknown,
                },
              ]
            : [
                {
                  key: "rate",
                  label: t("decision.amounts.rate"),
                  value: t("decision.amounts.noPenalty"),
                },
              ]),
        ]}
      />
      <Collapse
        ghost
        size="small"
        className={styles.more}
        items={[
          {
            key: "how",
            label: t("decisionLite.amounts.how"),
            children: (
              <>
                <InfoGrid
                  items={[
                    {
                      key: "raw",
                      label: t("liveDecision.exactPenalty"),
                      value: (
                        <Typography.Text code>
                          {trace.penalty?.exact ?? unknown}
                        </Typography.Text>
                      ),
                    },
                  ]}
                />
                <div className={styles.panelNote}>
                  {t("decision.amounts.note")}
                </div>
              </>
            ),
          },
        ]}
      />
    </SideSection>
  );
}

export function AmountsPanel({
  evaluation,
  trace,
  milestone,
  placeholder,
}: {
  evaluation?: Evaluation;
  trace?: EvaluationTrace;
  milestone?: Milestone;
  placeholder?: ReactNode;
}) {
  const { t } = useTranslation("milestones");
  if (placeholder !== undefined && (!evaluation || !trace))
    return (
      <SideSection title={t("decisionLite.amounts.title")}>
        {placeholder}
      </SideSection>
    );
  return evaluation && trace ? (
    <AmountsPanelAvailable evaluation={evaluation} trace={trace} />
  ) : (
    <>
      {milestone ? <ExecutionAmounts milestone={milestone} /> : null}
      <UnavailablePanel titleKey="decisionLite.amounts.title" />
    </>
  );
}
