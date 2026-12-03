import { Money } from "@/shared/ui/Money";
import { UnavailablePanel } from "./UnavailablePanel";
import { Alert, Space } from "antd";
import {
  AuditOutlined,
  ExclamationCircleOutlined,
  PrinterOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { Decision, Evaluation } from "../types";
import type { Milestone } from "../api";
import { usePermission } from "@/shared/auth/Can";
import { statusRepeatsDecision } from "@/shared/lib/domain";
import { capabilities } from "../legacyApi";
import { formatDateTime } from "@/shared/lib/format";
import { MilestoneStatusTag } from "@/shared/ui/DomainTags";
import { ActionBar } from "@/shared/ui/ActionBar";
import { KeyFigures, SideSection } from "@/shared/ui/SidePanel";
import { TechnicalDetails, TrackingCode } from "@/shared/ui/TechnicalInfo";
import styles from "./MilestoneDecision.module.css";

interface DecisionBannerProps {
  evaluation: Evaluation;
  milestone: Milestone;
}

const isZero = (amount: string) => /^0+$/.test(amount);

/** Headline colour per decision: amber means held and nothing else. */
const headlineTone: Record<Decision, string | undefined> = {
  HOLD: "warning",
  RELEASE: "success",
  REJECT: "danger",
  PENALTY: undefined,
};

/** Headline of the decision: the decision in words, its reason, the amounts, the next step and the actor's actions. */
function DecisionBannerAvailable({
  evaluation,
  milestone,
}: DecisionBannerProps) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const navigate = useNavigate();
  const mayTransfer = usePermission("payments:transfer");
  const maySubmit = usePermission("evidence:submit");
  const mayApprove = usePermission("approvals:approve");
  const mayDispute = usePermission("disputes:open");
  const mayResolve = usePermission("disputes:resolve");
  const actions = {
    submit: maySubmit,
    approve: mayApprove,
    reject: false,
    openDispute: mayDispute,
    resolveDispute: mayResolve,
  };
  const contract = { id: evaluation.contractId };
  const base = `/contracts/${encodeURIComponent(contract.id)}/milestones/${milestone.sequence}`;
  const canVote = actions.approve || actions.reject;
  const voteIsPrimary = !actions.submit;
  return (
    <SideSection>
      <div className={styles.bannerHeadline}>
        <h2
          data-tone={headlineTone[evaluation.decision]}
          data-decision={evaluation.decision}
        >
          {td(`decision.${evaluation.decision}`)}
        </h2>
        {statusRepeatsDecision(
          evaluation.milestoneStatus,
          evaluation.decision,
        ) ? null : (
          <MilestoneStatusTag status={evaluation.milestoneStatus} />
        )}
      </div>
      <p className={styles.reason}>
        {td(`reason.${evaluation.reasonCode}`, {
          defaultValue: evaluation.reasonCode,
        })}
      </p>
      <KeyFigures
        items={[
          {
            key: "planned",
            label: t("decisionLite.figures.planned"),
            unit: t("restore.currency"),
            value: (
              <Money value={evaluation.amounts.plannedVnd} context="full" />
            ),
          },
          {
            key: "penalty",
            label: t("decisionLite.figures.penalty"),
            unit: t("restore.currency"),
            value: (
              <Money value={evaluation.amounts.penaltyVnd} context="full" />
            ),
            tone: isZero(evaluation.amounts.penaltyVnd) ? undefined : "warning",
          },
          {
            key: "payable",
            label: t("decisionLite.figures.payable"),
            unit: t("restore.currency"),
            value: (
              <Money value={evaluation.amounts.payableVnd} context="full" />
            ),
            tone: isZero(evaluation.amounts.payableVnd) ? undefined : "success",
          },
        ]}
      />
      {canVote && !capabilities.approvalPreview ? (
        <div className={styles.projected}>
          <UnavailablePanel featureKey="approvalPreview" />
        </div>
      ) : null}
      <div className={styles.next}>
        <span>{t("decision.next")}</span>{" "}
        <b>{t("liveDecision.missingValue")}</b>
      </div>
      {evaluation.legalWarning ? (
        <Alert type="warning" showIcon title={t("liveDecision.legalWarning")} />
      ) : null}
      <div className={styles.bannerActions}>
        <ActionBar
          testId="decision-actions"
          actions={[
            {
              key: "export",
              label: t("decision.actions.export"),
              icon: <PrinterOutlined />,
              onClick: () => window.print(),
            },
            ...(actions.openDispute && !actions.resolveDispute
              ? [
                  {
                    // Raising a dispute flags a problem, so it is not the main action.
                    key: "openDispute",
                    label: t("decision.actions.openDispute"),
                    icon: <ExclamationCircleOutlined />,
                    onClick: () => navigate(`${base}/dispute`),
                    button: { color: "orange", variant: "outlined" } as const,
                  },
                ]
              : []),
            ...(actions.submit
              ? [
                  {
                    key: "submit",
                    label: t("decision.actions.submit"),
                    pinned: true,
                    button: { type: "primary" } as const,
                    onClick: () =>
                      navigate(
                        `/submissions/${contract.id}/${milestone.sequence}`,
                      ),
                  },
                ]
              : []),
            ...(canVote
              ? [
                  {
                    key: "approve",
                    label: t("decision.actions.approve"),
                    icon: voteIsPrimary ? undefined : <AuditOutlined />,
                    pinned: voteIsPrimary,
                    button: {
                      type: voteIsPrimary ? "primary" : "default",
                    } as const,
                    onClick: () =>
                      navigate(
                        `/approvals/${contract.id}/${milestone.sequence}`,
                      ),
                  },
                ]
              : []),
            ...(actions.resolveDispute
              ? [
                  {
                    key: "resolveDispute",
                    label: t("decision.actions.resolveDispute"),
                    pinned: true,
                    button: { type: "primary" } as const,
                    onClick: () => navigate(`${base}/dispute`),
                  },
                ]
              : []),
            ...(mayTransfer && evaluation.paysOut
              ? [
                  {
                    key: "transfer",
                    label: t("decision.actions.transfer"),
                    pinned: true,
                    button: {
                      color: "green",
                      variant: "solid",
                    } as const,
                    disabled: true,
                    onClick: () => undefined,
                    testId: "transfer-payment",
                  },
                ]
              : []),
          ]}
        />
      </div>
    </SideSection>
  );
}

/** Graded codes, engine run and record source, folded at the bottom of the decision card. */
export function DecisionTechnical({ evaluation }: { evaluation: Evaluation }) {
  const { t } = useTranslation("milestones");
  const { t: tc } = useTranslation("common");
  const { t: td } = useTranslation("domain");
  return (
    <SideSection>
      <TechnicalDetails
        items={[
          {
            key: "codes",
            label: tc("technical.codes"),
            value: (
              <Space size={8} wrap>
                <TrackingCode code={evaluation.milestoneId} />
                <TrackingCode code={evaluation.reasonCode} />
                <TrackingCode code={evaluation.ruleId} />
              </Space>
            ),
          },
          {
            key: "run",
            label: tc("technical.run"),
            value: t("decision.runLine", {
              run: evaluation.evaluationId ?? t("liveDecision.missingValue"),
              at: formatDateTime(evaluation.evaluatedAt),
              spec: evaluation.reproducibility.engine.specVersion,
              confidence: evaluation.confidence.score,
            }),
          },
          {
            key: "source",
            label: tc("technical.source"),
            value: t("liveDecision.missingValue"),
          },
          {
            key: "confidence",
            label: t("liveDecision.confidence"),
            value: (
              <>
                {evaluation.confidence.score}
                <ul>
                  {evaluation.confidence.factors.map((factor, index) => (
                    <li key={index}>
                      {td(`confidence.${factor}`, { defaultValue: factor })}
                    </li>
                  ))}
                </ul>
              </>
            ),
          },
          ...(
            [
              ["factsSha256", evaluation.reproducibility.factsSha256],
              ["decisionSha256", evaluation.reproducibility.decisionSha256],
              ["engineBuild", evaluation.reproducibility.engine.build],
            ] as const
          ).map(([key, hash]) => ({
            key,
            label: t(`liveDecision.${key}`),
            value: (
              <span style={{ wordBreak: "break-all" }}>
                <TrackingCode code={hash} />
              </span>
            ),
          })),
        ]}
      />
    </SideSection>
  );
}

export function DecisionBanner(props: Partial<DecisionBannerProps>) {
  return props.evaluation && props.milestone ? (
    <DecisionBannerAvailable
      evaluation={props.evaluation}
      milestone={props.milestone}
    />
  ) : (
    <UnavailablePanel titleKey="restore.decisionTitle" featureKey="decision" />
  );
}
