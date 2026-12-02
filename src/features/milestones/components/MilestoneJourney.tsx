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
  type Milestone,
  type PendingItem,
} from "../api";
import { PendingCard } from "./PendingItems";
import type { Evaluation } from "../types";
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
}: {
  milestone: Milestone;
  current?: JourneyStage;
  evaluation?: Evaluation;
  /**
   * Where a stage leads, when its screen is not the default one: a screen that owns a stage (for
   * example payment approval) points it there. Omit it and every stage keeps its default link.
   */
  links?: Partial<Record<JourneyStage, string>>;
}) {
  const { t } = useTranslation("execution");
  const mayReadDisputes = usePermission("disputes:read");
  const mayRead = usePermission("contracts:read");
  const mayApprove = usePermission(
    ["approvals:approve", "payments:transfer"],
    "any",
  );
  const defaults: Record<JourneyStage, string | undefined> = {
    evidence: milestoneActionPath(milestone.id),
    approval: `${milestoneActionPath(milestone.id)}#approval`,
    dispute: mayReadDisputes
      ? disputePath(milestone.contractId, milestone.sequence)
      : undefined,
    decision: mayRead
      ? `/contracts/${encodeURIComponent(milestone.contractId)}/milestones/${milestone.sequence}/decision`
      : undefined,
    payment:
      mayRead && mayApprove
        ? `/approvals/${encodeURIComponent(milestone.contractId)}/${milestone.sequence}`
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
          const state =
            stage === "decision" && evaluation ? "done" : stateOf(items);
          const href = links[stage];
          const here = current === stage;
          const content = (
            <>
              <StageIcon state={state} />
              <span className={styles.text}>
                <span className={styles.name}>{t(`journey.${stage}`)}</span>
                <span className={styles.status}>
                  {stage === "decision"
                    ? evaluation
                      ? t(`domain:decision.${evaluation.decision}`)
                      : t(`status.${milestone.status}`)
                    : t(`journeyState.${state}`)}
                </span>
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
