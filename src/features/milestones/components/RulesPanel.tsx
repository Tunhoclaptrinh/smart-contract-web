import type { ReactNode } from "react";
import { UnavailablePanel } from "./UnavailablePanel";
import { useState } from "react";
import { Alert, Button, Table, Tag, Tooltip, Typography } from "antd";
import { useTranslation } from "react-i18next";
import type {
  Evaluation,
  EvaluationTrace,
  RuleOutcome,
  RuleSetVersion,
} from "../types";
import { DecisionTag } from "@/shared/ui/DomainTags";
import { SideSection } from "@/shared/ui/SidePanel";
import { TechnicalList, TrackingCode } from "@/shared/ui/TechnicalInfo";
import { rulesFor } from "../lib/decision";
import styles from "./MilestoneDecision.module.css";

export const outcomeColor: Record<RuleOutcome, string> = {
  NOT_MATCHED: "default",
  MATCHED: "success",
  OVERRIDDEN: "warning",
  NOT_EVALUATED: "default",
  SET_ASIDE: "warning",
  FAILED: "error",
};

/** The rule that decided the milestone, with the full rule table behind a toggle. */
function RulesPanelAvailable({
  evaluation,
  trace,
  versions,
}: {
  evaluation: Evaluation;
  trace: EvaluationTrace;
  versions: RuleSetVersion[];
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const [allRules, setAllRules] = useState(false);
  const definitions = rulesFor(evaluation, versions);
  const rules = trace.rules.map((row) => {
    const definition = definitions.find((item) => item.rule_id === row.ruleId);
    return {
      id: row.ruleId,
      outcome: row.outcome,
      priority: definition?.priority,
      condition: definition?.condition_expression,
      decision: definition?.decision,
      reasonCode: definition?.reason_code,
      payableFormula: definition?.payable_amount_formula,
      penaltyFormula: definition?.penalty_amount_formula,
    };
  });
  const matchedRule = rules.find((rule) => rule.outcome === "MATCHED");
  // A fallback selection means a safety check held the milestone although a rule matched or failed.
  const selection = evaluation.selection;
  const heldBySafety = selection && selection !== "FIRST_MATCH";
  const ruleSentence = (rule: (typeof rules)[number]) =>
    td(`ruleCondition.${rule.reasonCode}`, {
      defaultValue: rule.condition ?? t("liveDecision.missingValue"),
    });
  return (
    <SideSection
      title={t("decisionLite.rules.title")}
      extra={
        matchedRule ? (
          <Button
            type="link"
            size="small"
            className={styles.ruleToggle}
            aria-expanded={allRules}
            onClick={() => setAllRules((open) => !open)}
          >
            {allRules
              ? t("decisionLite.rules.hideAll")
              : t("decisionLite.rules.showAll", { count: rules.length })}
          </Button>
        ) : null
      }
    >
      <TechnicalList
        items={[
          {
            key: "ruleSet",
            label: t("liveDecision.ruleSet"),
            value: (
              <TrackingCode code={evaluation.reproducibility.ruleSet.id} />
            ),
          },
          {
            key: "version",
            label: t("liveDecision.version"),
            value: evaluation.reproducibility.ruleSet.version,
          },
          {
            key: "sha256",
            label: t("liveDecision.sha256"),
            value: (
              <span style={{ wordBreak: "break-all" }}>
                <TrackingCode
                  code={evaluation.reproducibility.ruleSet.sha256}
                />
              </span>
            ),
          },
        ]}
      />
      {!definitions.length ? (
        <Alert
          type="info"
          showIcon
          title={t("liveDecision.ruleDefinitionsMissing")}
        />
      ) : null}
      {matchedRule ? (
        <p className={styles.matchedRule}>{ruleSentence(matchedRule)}</p>
      ) : null}
      {heldBySafety ? (
        <Alert
          type="warning"
          showIcon
          className={styles.selectionNote}
          message={t(`decisionLite.rules.selection.${selection}`)}
        />
      ) : null}
      {allRules || !matchedRule ? (
        <div className={styles.ruleTable}>
          <Table
            size="small"
            rowKey="id"
            pagination={false}
            dataSource={rules}
            scroll={{ x: "max-content" }}
            rowClassName={(rule) =>
              rule.outcome === "MATCHED" ? "scw-row-selected" : ""
            }
            columns={[
              {
                key: "priority",
                title: t("decision.rules.priority"),
                render: (_, r) => (
                  <b>{r.priority ?? t("liveDecision.missingValue")}</b>
                ),
              },
              {
                key: "id",
                title: t("decision.rules.rule"),
                render: (_, r) => <TrackingCode code={r.id} />,
              },
              {
                key: "condition",
                title: t("decision.rules.condition"),
                // Business wording first; the Data Pack expression stays in the tooltip.
                render: (_, r) => (
                  <Tooltip
                    title={
                      <Typography.Text code style={{ color: "inherit" }}>
                        {r.condition}
                      </Typography.Text>
                    }
                  >
                    <span>{ruleSentence(r)}</span>
                  </Tooltip>
                ),
              },
              {
                key: "decision",
                title: t("decision.rules.decision"),
                render: (_, r) =>
                  r.decision ? (
                    <DecisionTag decision={r.decision} />
                  ) : (
                    t("liveDecision.missingValue")
                  ),
              },
              {
                key: "reason",
                title: t("decision.rules.reason"),
                render: (_, r) =>
                  r.reasonCode
                    ? td(`reason.${r.reasonCode}`, {
                        defaultValue: r.reasonCode,
                      })
                    : t("liveDecision.missingValue"),
              },
              {
                key: "formula",
                title: t("decision.rules.formula"),
                render: (_, r) => (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {r.payableFormula ?? t("liveDecision.missingValue")} /{" "}
                    {r.penaltyFormula ?? t("liveDecision.missingValue")}
                  </Typography.Text>
                ),
              },
              {
                key: "outcome",
                title: t("decision.rules.outcome"),
                render: (_, r) => (
                  <Tag color={outcomeColor[r.outcome]}>
                    {td(`ruleOutcome.${r.outcome}`)}
                  </Tag>
                ),
              },
            ]}
          />
        </div>
      ) : null}
    </SideSection>
  );
}

export function RulesPanel({
  evaluation,
  trace,
  versions,
  placeholder,
}: {
  evaluation?: Evaluation;
  trace?: EvaluationTrace;
  versions?: RuleSetVersion[];
  placeholder?: ReactNode;
}) {
  const { t } = useTranslation("milestones");
  if (placeholder !== undefined && (!evaluation || !trace || !versions))
    return (
      <SideSection title={t("decisionLite.rules.title")}>
        {placeholder}
      </SideSection>
    );
  return evaluation && trace && versions ? (
    <RulesPanelAvailable
      evaluation={evaluation}
      trace={trace}
      versions={versions}
    />
  ) : (
    <UnavailablePanel
      titleKey="decisionLite.rules.title"
      featureKey="decision"
    />
  );
}
