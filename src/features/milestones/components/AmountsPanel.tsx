import { formatMoney } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { UnavailablePanel } from "./UnavailablePanel";
import { ExecutionAmounts } from "./ExecutionAmounts";
import type { Milestone } from "../api";
import { Collapse } from "antd";
import { useTranslation } from "react-i18next";
import type { MilestoneDetail } from "../types";
import {
  formatDate,
  formatDateTime,
  formatDecimalString,
} from "@/shared/lib/format";
import { InfoGrid, SideSection } from "@/shared/ui/SidePanel";
import styles from "./MilestoneDecision.module.css";

/** Deadline, completion and lateness behind the amounts; the calculation is folded away. */
function AmountsPanelAvailable({ money }: { money: MilestoneDetail["money"] }) {
  const { t } = useTranslation("milestones");
  return (
    <SideSection title={t("decisionLite.amounts.title")}>
      <InfoGrid
        items={[
          {
            key: "due",
            label: t("decision.amounts.deadline"),
            value: money.dueDate
              ? t("decision.amounts.deadlineValue", {
                  due: formatDate(money.dueDate),
                  grace: money.graceDays,
                  deadline: formatDate(money.deadline),
                })
              : t("decision.amounts.noDue"),
          },
          {
            key: "completed",
            label: t("decision.amounts.completed"),
            value: money.completedAt
              ? formatDateTime(money.completedAt)
              : t("decision.amounts.notCompleted"),
          },
          {
            key: "late",
            label: t("decision.amounts.lateDays"),
            value: t("decision.amounts.lateDaysValue", {
              count: money.daysLate,
            }),
          },
          ...(money.latePenalty
            ? [
                {
                  key: "rate",
                  label: t("decision.amounts.rate"),
                  value: t("decision.amounts.rateValue", {
                    rate: formatDecimalString(money.penaltyRatePct),
                  }),
                },
                // The worked formula, so the penalty never has to be inferred from the cap.
                ...(money.daysLate > 0
                  ? [
                      {
                        key: "formula",
                        label: t("decision.amounts.formula"),
                        value: t("decision.amounts.formulaValue", {
                          rate: formatDecimalString(money.penaltyRatePct),
                          count: money.daysLate,
                          planned: formatMoney(money.plannedVnd, "full"),
                          penalty: formatMoney(money.rawPenaltyVnd, "full"),
                        }),
                      },
                    ]
                  : []),
                {
                  key: "cap",
                  label: t("decision.amounts.cap", {
                    cap: formatDecimalString(money.maxPenaltyPct),
                  }),
                  value: <Money value={money.capVnd} context="full" />,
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
                      label: t("decision.amounts.raw"),
                      value: (
                        <Money value={money.rawPenaltyVnd} context="full" />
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
  money,
  milestone,
}: {
  money?: MilestoneDetail["money"];
  milestone?: Milestone;
}) {
  return money ? (
    <AmountsPanelAvailable money={money} />
  ) : (
    <>
      {milestone ? <ExecutionAmounts milestone={milestone} /> : null}
      <UnavailablePanel titleKey="decisionLite.amounts.title" />
    </>
  );
}
