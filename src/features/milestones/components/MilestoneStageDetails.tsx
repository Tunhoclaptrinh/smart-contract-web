import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { listDisputes } from "@/features/disputes/api";
import { usePermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { formatDate, formatDateTime, formatMoney } from "@/shared/lib/format";
import {
  executionQuery,
  getMilestoneHistory,
  listEvidence,
  listRuleSets,
  type Execution,
  type Milestone,
  type PendingItem,
} from "../api";
import { useLatestDecision } from "../hooks/useLatestDecision";
import { rulesFor } from "../lib/decision";
import type { PaymentOrder } from "../paymentOrders";
import type { Evaluation } from "../types";
import type { JourneyStage } from "./MilestoneJourney";
import { PendingDetailCard, type PendingDetailRow } from "./PendingItems";
import styles from "./MilestoneJourney.module.css";

function evidenceRole(item: PendingItem) {
  if (item.subject === "CONTRACT_SIGNED") return undefined;
  if (item.side === "BUYER") return "LEGAL_REVIEWER";
  if (item.side === "SUPPLIER") return "SUPPLIER";
}

const evidenceRule = (item: PendingItem) =>
  item.kind === "UNAUTHORIZED"
    ? "UNAUTHORIZED_EVENT"
    : "MISSING_REQUIRED_EVENT";

const stateOf = (state: string) =>
  state === "DONE" || state === "BLOCKING" || state === "WAITING"
    ? state
    : undefined;

function graceEnd(
  date: string | null,
  days: string | boolean | null | undefined,
) {
  if (!date || typeof days !== "string" || !/^\d{1,3}$/.test(days)) return;
  const day = new Date(`${date}T12:00:00`);
  if (Number.isNaN(day.getTime())) return;
  day.setDate(day.getDate() + Number(days));
  return formatDate(day);
}

/** The extra reads run only while a step's popover is mounted. */
export function MilestoneStageDetails({
  stage,
  label,
  items,
  milestone,
  contract,
  evaluation,
  order,
}: {
  stage: JourneyStage;
  label: string;
  items: PendingItem[];
  milestone: Milestone;
  contract?: Execution;
  evaluation?: Evaluation;
  order?: PaymentOrder;
}) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { t: te } = useTranslation("execution");
  const { t: tc } = useTranslation("common");
  const { user } = useSession();
  const mayReadDisputes = usePermission("disputes:read");
  const id = milestone.id;
  const completed = items.filter((item) => item.state === "DONE");
  const overview = useQuery({
    ...executionQuery(milestone.contractId),
    enabled: !contract && items.length > 0,
    retry: false,
  });
  const parties = contract ?? overview.data?.contract;
  const latest = useLatestDecision(
    !evaluation && (items.length > 0 || stage === "decision") ? id : undefined,
  );
  const detail = evaluation ?? latest.data ?? undefined;
  const decision = detail ?? milestone.evaluation;
  const catalog = useQuery({
    queryKey: ["decision-rule-sets"],
    queryFn: ({ signal }) => listRuleSets(signal),
    enabled: !!detail,
    staleTime: 30_000,
    retry: false,
  });
  const evidence = useQuery({
    queryKey: ["milestone-evidence", id, user?.id],
    queryFn: ({ signal }) => listEvidence(id, signal),
    enabled:
      stage === "evidence" &&
      completed.some((item) => item.subject !== "CONTRACT_SIGNED"),
    retry: false,
  });
  const history = useQuery({
    queryKey: ["milestone-history", id, user?.id],
    queryFn: ({ signal }) => getMilestoneHistory(id, signal),
    enabled:
      stage === "approval" &&
      completed.length === 1 &&
      !!detail?.facts.evidence,
    retry: false,
  });
  const disputes = useQuery({
    queryKey: ["milestone-disputes", id, user?.id],
    queryFn: ({ signal }) => listDisputes(id, signal),
    enabled: stage === "dispute" && mayReadDisputes,
    retry: false,
  });
  const missing = t("journey.details.unavailable");
  const row = (key: string, value: ReactNode): PendingDetailRow => ({
    key,
    label: t(`pending.field.${key}`),
    value: value ?? missing,
  });
  const describeReason = (reason: string) =>
    td(`reason.${reason}`, { defaultValue: reason });
  const definitions = detail ? rulesFor(detail, catalog.data ?? []) : [];
  const relatedRule = (reason: string) => {
    const rule = definitions.find(
      (entry) =>
        entry.reason_code === reason &&
        detail?.trace.rules.some(({ ruleId }) => ruleId === entry.rule_id),
    );
    return (
      rule &&
      t("pending.ruleValue", {
        priority: rule.priority,
        reason: describeReason(rule.reason_code),
      })
    );
  };
  const appliedRule =
    detail && (relatedRule(detail.reasonCode) ?? detail.ruleId);
  const doneApproval = history.data?.filter(
    (event) =>
      event.kind === "APPROVAL" && detail?.facts.evidence?.includes(event.id),
  );
  const approvals = milestone.pending.filter(({ kind }) => kind === "APPROVAL");
  const approvalProgress =
    detail?.facts.quorum !== undefined &&
    detail.facts.validApprovalCount !== undefined
      ? t("pending.progress", {
          done: detail.facts.validApprovalCount,
          quorum: detail.facts.quorum,
        })
      : t("journey.details.approvalsRecorded", {
          count: approvals.filter(({ state }) => state === "DONE").length,
        });

  const itemCard = (item: PendingItem) => {
    const state = stateOf(item.state);
    const party =
      item.side === "BUYER"
        ? parties?.buyer.name
        : item.side === "SUPPLIER"
          ? parties?.supplier.name
          : undefined;
    const side = td(`side.${item.side}`, { defaultValue: missing });
    const rows = [row("party", party ? `${side} · ${party}` : side)];
    let title = te(`condition.${item.subject ?? item.kind}`, {
      defaultValue: td(`pendingKind.${item.kind}`, {
        defaultValue: te("condition.unknown"),
      }),
    });
    let hint = state ? t(`pending.hint.${state}`) : label;

    if (stage === "evidence") {
      const role = evidenceRole(item);
      if (role) rows.push(row("role", tc(`roles.${role}.name`)));
      if (state === "DONE") {
        const record = evidence.data?.find(
          (entry) =>
            entry.eventType === item.subject &&
            (detail?.facts.evidence?.includes(entry.id) ||
              entry.verificationStatus === "VERIFIED"),
        );
        const at =
          item.subject === "CONTRACT_SIGNED"
            ? parties?.binding?.sealedAt
            : record?.submittedAt;
        rows.push(
          row(
            "done",
            at &&
              (record?.signedBy
                ? t("pending.doneBy", {
                    name: record.signedBy,
                    at: formatDateTime(at),
                  })
                : formatDateTime(at)),
          ),
        );
      }
      if (milestone.dueDate)
        rows.push(row("deadline", formatDate(milestone.dueDate)));
      const end = graceEnd(
        milestone.dueDate,
        detail?.trace.variables.grace_period_days,
      );
      if (end) rows.push(row("grace", end));
      rows.push(row("rule", relatedRule(evidenceRule(item))));
    }

    if (stage === "approval") {
      title = td(`approvalRole.${item.subject}`, { defaultValue: title });
      rows.push(row("role", title));
      const at = doneApproval?.length === 1 ? doneApproval[0].at : undefined;
      rows.push(
        state === "DONE"
          ? row("done", at && formatDateTime(at))
          : row("people", undefined),
      );
      rows.push(row("progress", approvalProgress));
      rows.push(row("rule", relatedRule("APPROVAL_QUORUM_NOT_MET")));
    }

    if (stage === "payment") {
      title = order ? t(`payment.order.status.${order.status}`) : label;
      hint =
        state === "DONE"
          ? t("pending.hint.DONE")
          : t("journey.details.paymentHint");
      rows.push(row("role", tc("roles.FINANCE_APPROVER.name")));
      if (state !== "DONE") rows.push(row("people", undefined));
      const orderId = milestone.payment?.orderId ?? order?.id;
      if (orderId) rows.push(row("order", orderId));
      if (order?.createdAt)
        rows.push(row("created", formatDateTime(order.createdAt)));
      if (milestone.payment?.settledAt)
        rows.push(row("done", formatDateTime(milestone.payment.settledAt)));
      rows.push(row("rule", appliedRule));
    }

    return (
      <PendingDetailCard
        key={item.key}
        state={state}
        title={title}
        hint={hint}
        rows={rows}
      />
    );
  };

  let content: ReactNode = items.map(itemCard);
  if (stage === "dispute" && mayReadDisputes && disputes.data) {
    content =
      disputes.data.length > 0 ? (
        disputes.data.map((dispute) => (
          <PendingDetailCard
            key={dispute.id}
            state={dispute.status === "OPEN" ? "BLOCKING" : "DONE"}
            title={t(`journey.details.dispute.${dispute.status}`)}
            hint={
              dispute.note || t(`journey.details.dispute.${dispute.status}`)
            }
            rows={[row("opened", formatDateTime(dispute.openedAt))]}
          />
        ))
      ) : (
        <PendingDetailCard
          title={t("journey.stage.dispute")}
          hint={t("journey.disputeNone")}
          rows={[]}
        />
      );
  } else if (stage === "decision" && decision) {
    content = (
      <PendingDetailCard
        title={t("journey.stage.decision")}
        hint={td(`decision.${decision.decision}`)}
        rows={[
          row("reason", describeReason(decision.reasonCode)),
          row("rule", appliedRule),
          row("payable", formatMoney(decision.amounts.payableVnd)),
          ...(decision.evaluatedAt
            ? [row("evaluated", formatDateTime(decision.evaluatedAt))]
            : []),
        ]}
      />
    );
  } else if (!items.length) {
    content = (
      <PendingDetailCard
        title={te(`journey.${stage}`)}
        hint={label}
        rows={
          stage === "payment" && milestone.payment
            ? [
                row("order", milestone.payment.orderId),
                row("done", formatDateTime(milestone.payment.settledAt)),
              ]
            : []
        }
      />
    );
  }

  return (
    <div className={styles.cards} data-testid={`journey-details-${stage}`}>
      {content}
    </div>
  );
}
