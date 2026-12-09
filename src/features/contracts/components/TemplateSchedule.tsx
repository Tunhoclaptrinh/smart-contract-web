import "../registerLocales";
import { useTranslation } from "react-i18next";
import { Tag, Typography } from "antd";
import { formatDecimalString } from "@/shared/lib/format";
import type { Workflow } from "../types";
import styles from "./TemplateSchedule.module.css";

/** "30.00" reads "30", "12.50" reads "12,5": no trailing zeros after the comma. */
const percent = (value: string) =>
  formatDecimalString(value).replace(/,(\d*?)0+$/, (_, kept: string) =>
    kept ? `,${kept}` : "",
  );

/**
 * The payment schedule a contract template starts a draft from, in full: each instalment with its
 * share, the documents that prove it, when it falls due and whether late delivery is penalised.
 * Shown in the template's detail, so the administrator sees the whole bundle in one place, as
 * Ironclad's and SAP Ariba's templates hold their documents, tasks and approvals together.
 */
export function TemplateSchedule({
  workflow,
  fromType,
}: {
  workflow?: Workflow;
  /** The template names no schedule: the type's default is used. */
  fromType: boolean;
}) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  if (!workflow)
    return (
      <Typography.Text type="secondary">
        {t("templates.schedule.none")}
      </Typography.Text>
    );
  return (
    <div className={styles.schedule} data-testid="template-schedule">
      <div className={styles.head}>
        <Typography.Text strong>
          {fromType
            ? t("templates.schedule.default", { name: workflow.name })
            : workflow.name}
        </Typography.Text>
        <span>
          {/* The service refuses a schedule whose shares do not total 100.00
              (PAYMENT_PERCENT_TOTAL), so a stored one always does: nothing to add up here. */}
          {t("templates.schedule.total", { total: percent("100") })}
        </span>
      </div>
      <ol className={styles.stages}>
        {workflow.stages.map((stage) => (
          <li key={stage.sequence} className={styles.stage}>
            <span className={styles.number}>{stage.sequence}</span>
            <span className={styles.name}>
              {td(`milestoneType.${stage.type}`, { defaultValue: stage.name })}
            </span>
            <span className={styles.share}>
              {percent(stage.paymentPercent)}%
            </span>
            <span className={styles.meta}>
              {stage.offsetDays
                ? t("templates.schedule.offset", { count: stage.offsetDays })
                : t("templates.schedule.atStart")}
              {stage.latePenalty ? (
                <Tag color="orange" className={styles.penalty}>
                  {t("templates.schedule.penalty")}
                </Tag>
              ) : null}
            </span>
            <span className={styles.docs}>
              {stage.eventTypes.map((type) => (
                <Tag key={type}>{td(`eventType.${type}`)}</Tag>
              ))}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
