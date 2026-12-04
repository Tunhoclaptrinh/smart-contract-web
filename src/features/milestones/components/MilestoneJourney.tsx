import { Popover } from "antd";
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  ExclamationCircleFilled,
  MinusCircleOutlined,
} from "@ant-design/icons";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { usePermission } from "@/shared/auth/Can";
import {
  disputePath,
  milestoneActionPath,
  milestoneApprovalPath,
  milestoneDecisionPath,
  type Milestone,
  type PendingItem,
} from "../api";
import { PendingCard } from "./PendingItems";
import type { Evaluation } from "../types";
import { tv4WorkflowDemo } from "../lib/dependencyFixtures";
import { capabilities } from "../legacyApi";
import { demoPaymentHash, useDemoPayment } from "../lib/workflowDemo";
import styles from "./MilestoneJourney.module.css";

export type JourneyStage =
  "evidence" | "approval" | "dispute" | "decision" | "payment";

const KINDS: Record<JourneyStage, string[]> = {
  evidence: ["EVIDENCE", "UNAUTHORIZED"],
  approval: ["APPROVAL"],
  dispute: ["DISPUTE"],
  decision: ["REJECTION", "DATA_ISSUE"],
  payment: ["PAYMENT"],
};

function stateOf(items: PendingItem[]) {
  if (!items.length) return "none";
  if (items.some((item) => item.state === "BLOCKING")) return "blocking";
  if (items.some((item) => item.state === "WAITING")) return "waiting";
  return "done";
}

function StageIcon({ state }: { state: ReturnType<typeof stateOf> }) {
  if (state === "done") return <CheckCircleFilled className={styles.done} />;
  if (state === "blocking")
    return <ExclamationCircleFilled className={styles.blocking} />;
  if (state === "waiting")
    return <ClockCircleOutlined className={styles.waiting} />;
  return <MinusCircleOutlined className={styles.none} />;
}

export function MilestoneJourney({
  milestone,
  current,
  links: overrides,
  evaluation,
  demo,
}: {
  milestone: Milestone;
  current?: JourneyStage;
  evaluation?: Evaluation;
  demo?: { decision: boolean; payment: boolean; closed: boolean };
  /**
   * Where a stage leads, when its screen is not the default one: a screen that owns a stage (for
   * example payment approval) points it there. Omit it and every stage keeps its default link.
   */
  links?: Partial<Record<JourneyStage, string>>;
}) {
  const { t } = useTranslation("execution");
  const demoPayment =
    demo?.payment ?? (tv4WorkflowDemo && !capabilities.paymentInstruction);
  const payment = useDemoPayment(
    demo ? milestone : undefined,
    demo?.closed ?? false,
    evaluation,
  );
  const mayReadDisputes = usePermission("disputes:read");
  const mayRead = usePermission("contracts:read");
  const mayReadApprovals = usePermission("approvals:read");
  const mayTransfer = usePermission("payments:transfer");
  const decisionPath = milestoneDecisionPath(
    milestone.contractId,
    milestone.sequence,
  );
  const defaults: Record<JourneyStage, string | undefined> = {
    evidence: milestoneActionPath(milestone.id),
    approval: mayReadApprovals
      ? milestoneApprovalPath(milestone.contractId, milestone.sequence)
      : `${milestoneActionPath(milestone.id)}#approval`,
    dispute: mayReadDisputes
      ? disputePath(milestone.contractId, milestone.sequence)
      : undefined,
    decision: mayRead ? decisionPath : undefined,
    payment:
      mayRead && demoPayment
        ? `${decisionPath}${demoPaymentHash}`
        : mayRead && mayTransfer
          ? milestoneApprovalPath(milestone.contractId, milestone.sequence)
          : undefined,
  };
  const links = { ...defaults, ...overrides };
  return (
    <nav
      className={styles.journey}
      aria-label={t("journey.label")}
      data-testid="milestone-journey"
    >
      <ol>
        {(Object.keys(KINDS) as JourneyStage[]).map((stage) => {
          const items = milestone.pending.filter((item) =>
            KINDS[stage].includes(item.kind),
          );
          let state: ReturnType<typeof stateOf> = stateOf(items);
          let label = t(`journeyState.${state}`);
          if (stage === "decision") {
            if (evaluation) {
              state = "done";
              label = t(`domain:decision.${evaluation.decision}`);
            } else if (demo?.decision) {
              const released = payment.readiness === "ready";
              state = released ? "done" : "blocking";
              label = t(
                released
                  ? "milestones:workflowDemo.journey.release"
                  : "milestones:workflowDemo.journey.hold",
              );
            } else {
              label = t(`status.${milestone.status}`);
            }
          }
          if (stage === "payment" && demoPayment && !overrides?.payment) {
            label = t("milestones:workflowDemo.label");
            if (demo?.payment) {
              state = payment.canPay
                ? payment.state === "SENT"
                  ? "done"
                  : "waiting"
                : "blocking";
              label = t(
                `milestones:workflowDemo.journey.${payment.canPay ? payment.state : "blocked"}`,
              );
            }
          }
          const href = links[stage];
          const here = current === stage;
          const content = (
            <>
              <StageIcon state={state} />
              <span className={styles.text}>
                <span className={styles.name}>{t(`journey.${stage}`)}</span>
                <span className={styles.status}>{label}</span>
              </span>
            </>
          );
          const entry =
            href && !here ? (
              <Link to={href} className={styles.stage} data-state={state}>
                {content}
              </Link>
            ) : (
              <span
                className={styles.stage}
                data-state={state}
                aria-current={here ? "page" : undefined}
              >
                {content}
              </span>
            );
          return (
            <li key={stage}>
              {items.length ? (
                <Popover
                  trigger={["hover", "focus"]}
                  placement="bottom"
                  content={
                    <div className={styles.cards}>
                      {items.map((item) => (
                        <PendingCard key={item.key} item={item} />
                      ))}
                    </div>
                  }
                >
                  {entry}
                </Popover>
              ) : (
                entry
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
