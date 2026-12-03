import { UnavailablePanel } from "./UnavailablePanel";
import { Collapse, Space } from "antd";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import type { ReactNode } from "react";
import type { Evaluation, EvaluationTrace } from "../types";
import { Panel } from "@/shared/ui/Panel";
import { DecisionEventTable } from "./DecisionEventTable";
import { ExceptionPanel } from "./ExceptionPanel";
import { ReplayPanel } from "./ReplayPanel";
import { VariablesPanel } from "./VariablesPanel";
import styles from "./MilestoneDecision.module.css";

/** The restored disclosure retains events, variables, replay, history and exceptions. */
export function DecisionTrace({
  evaluation,
  trace,
  state,
  contractId = "",
  sequence = 0,
  milestoneId,
}: {
  evaluation?: Evaluation;
  trace?: EvaluationTrace;
  state?: ReactNode;
  contractId?: string;
  sequence?: number;
  milestoneId?: string;
}) {
  const { t } = useTranslation("milestones");
  const [params] = useSearchParams();
  return (
    <Panel as="div" className={styles.trace}>
      <Collapse
        ghost
        data-testid="trace-details"
        defaultActiveKey={params.has("event") ? ["trace"] : []}
        items={[
          {
            key: "trace",
            label: <b>{t("decisionLite.trace.title")}</b>,
            children: (
              <Space direction="vertical" size={24} style={{ width: "100%" }}>
                {state}
                <section>
                  <h3 className={styles.traceHeading}>
                    {t("decisionLite.trace.events", {
                      total: evaluation?.facts.evidence?.length ?? 0,
                    })}
                  </h3>
                  <DecisionEventTable
                    evidenceIds={evaluation?.facts.evidence}
                  />
                </section>
                <VariablesPanel
                  values={trace?.variables}
                  state={
                    state !== undefined ? (
                      <span>{t("liveDecision.missingValue")}</span>
                    ) : undefined
                  }
                />
                <ReplayPanel contractId={contractId} sequence={sequence} />
                <UnavailablePanel
                  titleKey="decision.history.title"
                  featureKey="decisionHistory"
                />
                <div id="exceptions">
                  <ExceptionPanel milestoneId={milestoneId} />
                </div>
              </Space>
            ),
          },
        ]}
      />
    </Panel>
  );
}
