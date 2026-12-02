import { useTranslation } from "react-i18next";
import { Card, Col, Row, Space, Tag, Typography } from "antd";
import { CheckOutlined } from "@ant-design/icons";
import { Money } from "@/shared/ui/Money";
import { formatDay } from "../lib/dates";
import type { Contract } from "../types";
import styles from "./ReviewOverview.module.css";

/**
 * The two cards at the top of a contract, as CodeCash's contract detail had them: the money
 * (value, milestones, how far the parties got) and the terms a reader checks first. Read-only.
 */
export function ReviewSummary({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const confirmed = contract.confirmations.filter(
    (item) => item.contractVersion === contract.version,
  ).length;
  const rows: [string, React.ReactNode][] = [
    [
      t("review.overview.value"),
      <Money key="v" value={contract.valueVnd} context="full" />,
    ],
    [t("review.overview.milestones"), contract.milestones.length],
    [
      t("review.overview.withPenalty"),
      contract.milestones.filter((m) => m.latePenalty).length,
    ],
    [t("review.overview.confirmed"), `${confirmed}/2`],
  ];
  return (
    <Row gutter={[16, 16]} align="top" data-testid="review-summary">
      <Col xs={24} xl={12}>
        <Card className={styles.card} title={t("review.overview.money")}>
          <dl className={styles.pairs}>
            {rows.map(([label, value]) => (
              <div key={label} className={styles.pair}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div
            className={styles.progress}
            role="progressbar"
            aria-valuenow={confirmed}
            aria-valuemin={0}
            aria-valuemax={2}
            aria-label={t("review.overview.confirmed")}
          >
            <span style={{ width: `${(confirmed / 2) * 100}%` }} />
          </div>
        </Card>
      </Col>
      <Col xs={24} xl={12}>
        <Card className={styles.card} title={t("review.terms.title")}>
          <div className={styles.terms}>
            <Term label={t("review.terms.policy")}>
              {td(`policy.${contract.approvalPolicy}`)}
            </Term>
            {contract.ruleSetId ? (
              <Term label={t("review.terms.ruleSet")}>
                <span data-testid="review-rule-set">
                  {td(`ruleSet.${contract.ruleSetId}`, {
                    defaultValue: contract.ruleSetId,
                  })}
                  {contract.ruleSetVersion
                    ? ` · ${contract.ruleSetVersion}`
                    : ""}
                </span>
              </Term>
            ) : null}
            <Term label={t("review.terms.period")}>
              {`${formatDay(contract.startDate)} – ${formatDay(contract.endDate)}`}
            </Term>
            <Term label={t("review.terms.penalty")}>
              {t("review.terms.penaltyValue", {
                grace: contract.graceDays,
                rate: contract.penaltyRatePct,
                cap: contract.maxPenaltyPct,
              })}
            </Term>
            <Term label={t("review.terms.payment")}>
              {contract.paymentTermDays === null
                ? t("review.terms.noPayment")
                : t("review.terms.paymentValue", {
                    days: contract.paymentTermDays,
                    rate: contract.latePaymentRatePct,
                  })}
            </Term>
          </div>
        </Card>
      </Col>
    </Row>
  );
}

function Term({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Typography.Text type="secondary">{label}</Typography.Text>
      <div className={styles.termValue}>{children}</div>
    </div>
  );
}

/**
 * The milestones as a timeline of cards (CodeCash's contract detail): the order on the left, the
 * name, due date and documents, the amount large on the right. Read-only; drafting edits them.
 */
export function MilestoneTimeline({ contract }: { contract: Contract }) {
  const { t } = useTranslation("contracts");
  const { t: td } = useTranslation("domain");
  const agreed = ![
    "DRAFT",
    "IN_REVIEW",
    "CHANGES_REQUESTED",
    "CANCELLED",
  ].includes(contract.state);
  return (
    <section aria-label={t("review.milestones.title")}>
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        {t("review.milestones.title")}
      </Typography.Title>
      <ol className={styles.timeline} data-testid="milestone-timeline">
        {contract.milestones.map((m) => (
          <li key={m.sequence} className={styles.step}>
            <span
              className={`${styles.dot} ${agreed ? styles.dotDone : ""}`}
              aria-hidden
            >
              {agreed ? <CheckOutlined /> : m.sequence}
            </span>
            <div className={styles.milestone}>
              <div className={styles.head}>
                <Space size={8} wrap>
                  <Typography.Text strong className={styles.name}>
                    {t("review.milestones.label", {
                      sequence: m.sequence,
                      name: td(`milestoneType.${m.type}`, {
                        defaultValue: m.name,
                      }),
                    })}
                  </Typography.Text>
                  <Tag bordered={false}>{`${m.paymentPercent}%`}</Tag>
                  {m.source === "EDITED" ? (
                    <Tag color="processing" bordered={false}>
                      {t("draft.milestones.edited")}
                    </Tag>
                  ) : null}
                </Space>
                <Money
                  value={m.plannedVnd}
                  context="full"
                  className={styles.amount}
                />
              </div>
              <Typography.Text type="secondary">
                {[
                  t("review.milestones.due", { date: formatDay(m.dueDate) }),
                  m.approval === "CONTRACT"
                    ? t("review.milestones.needsApproval")
                    : t("review.milestones.noApproval"),
                  m.latePenalty
                    ? t("review.milestones.penalty")
                    : t("review.milestones.noPenalty"),
                ].join(" · ")}
              </Typography.Text>
              {m.eventTypes?.length ? (
                <div className={styles.events}>
                  {m.eventTypes.map((event) => (
                    <Tag key={event} bordered={false} color="blue">
                      {td(`eventType.${event}`, { defaultValue: event })}
                    </Tag>
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
