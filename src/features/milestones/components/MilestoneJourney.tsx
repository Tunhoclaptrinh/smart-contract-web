import "../locales";
import { Popover } from "antd";
import {
  CheckCircleFilled,
  ClockCircleOutlined,
  ExclamationCircleFilled,
  MinusCircleOutlined,
} from "@ant-design/icons";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { PendingItem } from "../api";
import { useMilestoneRef } from "../hooks/useMilestoneRef";
import { fromExecution, PendingCard } from "./PendingItems";
import styles from "./MilestoneJourney.module.css";

export type JourneyStage =
  "evidence" | "approval" | "dispute" | "decision" | "payment";

type StageState = "done" | "blocking" | "waiting" | "none";

interface Stage {
  key: JourneyStage;
  href: string;
  state: StageState;
  status: string;
  items: PendingItem[];
}

/** Which pending items (`kind`, as execution names them) belong to which stage. */
const KINDS: Record<JourneyStage, string[]> = {
  evidence: ["EVIDENCE", "UNAUTHORIZED"],
  approval: ["APPROVAL"],
  dispute: ["DISPUTE"],
  decision: ["REJECTION", "DATA_ISSUE"],
  payment: ["PAYMENT"],
};

function stateOf(items: PendingItem[]): StageState {
  if (!items.length) return "none";
  if (items.some((i) => i.state === "BLOCKING")) return "blocking";
  if (items.some((i) => i.state === "WAITING")) return "waiting";
  return "done";
}

/**
 * The stages of one milestone, in the order the work happens, from the milestone's pending items.
 * Counts the API does not return (approval quorum, the decision) are not invented: the stage says
 * there is no data yet.
 */
function stagesOf(
  contractId: string,
  milestoneId: string | undefined,
  sequence: number,
  pending: PendingItem[] | undefined,
  t: TFunction,
): Stage[] {
  const base = `/contracts/${encodeURIComponent(contractId)}/milestones/${sequence}`;
  const of = (stage: JourneyStage) =>
    (pending ?? []).filter((item) => KINDS[stage].includes(item.kind));
  const count = (items: PendingItem[]) =>
    t("journey.pendingCount", {
      done: items.filter((i) => i.state === "DONE").length,
      total: items.length,
    });
  const evidence = of("evidence");
  const approval = of("approval");
  const dispute = of("dispute");
  const decision = of("decision");
  const payment = of("payment");
  const stages: Stage[] = [
    {
      key: "evidence",
      href: milestoneId
        ? `/submissions/${encodeURIComponent(milestoneId)}`
        : `/execution/contracts/${encodeURIComponent(contractId)}`,
      state: stateOf(evidence),
      status: evidence.length ? count(evidence) : t("journey.none"),
      items: evidence,
    },
    {
      key: "approval",
      href: `/approvals/${encodeURIComponent(contractId)}/${sequence}`,
      state: stateOf(approval),
      status: approval.length ? count(approval) : t("journey.approvalUnknown"),
      items: approval,
    },
    {
      key: "dispute",
      href: `${base}/dispute`,
      state: dispute.length ? stateOf(dispute) : "none",
      status: dispute.length
        ? t("journey.disputeOpen", { count: dispute.length })
        : t("journey.disputeNone"),
      items: dispute,
    },
    {
      key: "decision",
      href: `${base}/decision`,
      state: decision.length ? stateOf(decision) : "none",
      status: decision.length ? count(decision) : t("journey.decisionUnknown"),
      items: decision,
    },
  ];
  if (payment.length)
    stages.push({
      key: "payment",
      href: `/approvals/${encodeURIComponent(contractId)}/${sequence}`,
      state: stateOf(payment),
      status:
        payment[0].state === "DONE"
          ? t("journey.paymentDone")
          : t("journey.paymentWaiting"),
      items: payment,
    });
  return stages;
}

function StageIcon({ state }: { state: StageState }) {
  if (state === "done") return <CheckCircleFilled className={styles.done} />;
  if (state === "blocking")
    return <ExclamationCircleFilled className={styles.blocking} />;
  if (state === "waiting")
    return <ClockCircleOutlined className={styles.waiting} />;
  return <MinusCircleOutlined className={styles.none} />;
}

/**
 * The milestone's screens as one journey: evidence, approval, dispute, decision and payment. Each
 * stage links to the screen where it is handled and previews, on hover, what is open on it.
 */
export function MilestoneJourney({
  contractId,
  sequence,
  current,
}: {
  contractId: string;
  sequence: number;
  current: JourneyStage;
}) {
  const { t } = useTranslation("milestones");
  const { milestone, milestoneId } = useMilestoneRef(contractId, sequence);
  const stages = stagesOf(
    contractId,
    milestoneId,
    sequence,
    milestone?.pending,
    t,
  );
  return (
    <nav
      className={styles.journey}
      aria-label={t("journey.label")}
      data-testid="milestone-journey"
    >
      <ol>
        {stages.map((stage) => {
          const here = stage.key === current;
          // Open items first; a finished stage shows what was done.
          const open = stage.items.filter((i) => i.state !== "DONE");
          const shown = open.length ? open : stage.items;
          const link = (
            <Link
              to={stage.href}
              className={styles.stage}
              data-state={stage.state}
              aria-current={here ? "page" : undefined}
              data-testid={`journey-${stage.key}`}
            >
              <StageIcon state={stage.state} />
              <span className={styles.text}>
                <span className={styles.name}>
                  {t(`journey.stage.${stage.key}`)}
                </span>
                <span className={styles.status}>{stage.status}</span>
              </span>
            </Link>
          );
          return (
            <li key={stage.key}>
              {shown.length ? (
                <Popover
                  trigger={["hover", "focus"]}
                  placement="bottom"
                  content={
                    <div className={styles.cards}>
                      {shown.map((item) => (
                        <PendingCard
                          key={item.key}
                          item={fromExecution(item)}
                        />
                      ))}
                    </div>
                  }
                >
                  {link}
                </Popover>
              ) : (
                link
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
