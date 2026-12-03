import { useEffect, useRef } from "react";
import { Alert, Button, Collapse, Space, Tag, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { useCurrentUser } from "@/shared/auth/session";
import { formatDate } from "@/shared/lib/format";
import { Money } from "@/shared/ui/Money";
import { InfoGrid, SideCard, SideSection } from "@/shared/ui/SidePanel";
import type { Milestone } from "../api";
import type { Evaluation } from "../types";
import {
  demoPaymentHash,
  demoPaymentReadiness,
  useDemoAcceptance,
  useDemoPayment,
} from "../lib/workflowDemo";
import { ExecutionConditions } from "./ExecutionConditions";
import { PendingCard } from "./PendingItems";

function DemoTag() {
  const { t } = useTranslation("milestones");
  return <Tag color="gold">{t("workflowDemo.label")}</Tag>;
}

export function MockAcceptancePanel({
  milestone,
  closed,
}: {
  milestone: Milestone;
  closed: boolean;
}) {
  const { t } = useTranslation("milestones");
  const { role } = useCurrentUser();
  const [state, setState] = useDemoAcceptance(milestone.id);
  const canRequest =
    !closed &&
    role === "SUPPLIER" &&
    (state === "NONE" || state === "DECLINED") &&
    !milestone.pending.some(
      (item) =>
        item.state !== "DONE" &&
        (item.kind === "DISPUTE" ||
          (item.kind === "EVIDENCE" && item.side === "SUPPLIER")),
    );
  const canRespond = !closed && role === "CONTRACT_OWNER" && state === "OPEN";
  return (
    <SideSection title={t("acceptance.title")} extra={<DemoTag />}>
      <Space orientation="vertical">
        <Typography.Text>
          {t(`workflowDemo.acceptance.${state}`)}
        </Typography.Text>
        {canRequest ? (
          <Button onClick={() => setState("OPEN")}>
            {t("workflowDemo.requestAcceptance")}
          </Button>
        ) : null}
        {canRespond ? (
          <Space wrap>
            <Button onClick={() => setState("CONFIRMED")}>
              {t("workflowDemo.confirmAcceptance")}
            </Button>
            <Button onClick={() => setState("DECLINED")}>
              {t("workflowDemo.declineAcceptance")}
            </Button>
          </Space>
        ) : null}
      </Space>
    </SideSection>
  );
}

export function DemoPendingItems({ milestone }: { milestone: Milestone }) {
  const { t } = useTranslation("milestones");
  const items = milestone.pending.filter((item) => item.state !== "DONE");
  return (
    <SideSection title={t("restore.pending")}>
      {items.length ? (
        <Space wrap>
          {items.map((item) => (
            <PendingCard key={item.key} item={item} />
          ))}
        </Space>
      ) : (
        <Typography.Text type="secondary">
          {t("execution:nothingBlocking")}
        </Typography.Text>
      )}
    </SideSection>
  );
}

export function MockDecisionPanels({
  milestone,
  closed,
}: {
  milestone: Milestone;
  closed: boolean;
}) {
  const { t } = useTranslation("milestones");
  const readiness = demoPaymentReadiness(milestone, closed);
  const ready = readiness === "ready";
  const reason = t(`workflowDemo.readiness.${readiness}`);
  return (
    <>
      <Alert
        type={ready ? "success" : "warning"}
        showIcon
        title={t(ready ? "workflowDemo.release" : "workflowDemo.hold")}
        description={reason}
      />
      <ExecutionConditions items={milestone.pending} />
      <SideSection title={t("decisionLite.amounts.title")} extra={<DemoTag />}>
        <InfoGrid
          items={[
            {
              key: "due",
              label: t("workflowDemo.due"),
              value: milestone.dueDate ? formatDate(milestone.dueDate) : "—",
            },
            {
              key: "planned",
              label: t("workflowDemo.planned"),
              value: <Money value={milestone.plannedVnd} context="full" />,
            },
            {
              key: "payable",
              label: t("workflowDemo.payable"),
              value: (
                <Money
                  value={ready ? milestone.plannedVnd : "0"}
                  context="full"
                />
              ),
            },
          ]}
        />
      </SideSection>
      <SideSection title={t("decisionLite.rules.title")} extra={<DemoTag />}>
        <Collapse
          ghost
          items={[
            {
              key: "demo-rule",
              label: t("restore.decisionTitle"),
              children: <Typography.Paragraph>{reason}</Typography.Paragraph>,
            },
          ]}
        />
      </SideSection>
    </>
  );
}

export function MockPaymentPanel({
  milestone,
  closed,
  evaluation,
}: {
  milestone: Milestone;
  closed: boolean;
  evaluation?: Evaluation;
}) {
  const { t } = useTranslation("milestones");
  const { role } = useCurrentUser();
  const { hash } = useLocation();
  const section = useRef<HTMLElement>(null);
  const { readiness, amount, canPay, state, setState } = useDemoPayment(
    milestone,
    closed,
    evaluation,
  );
  const canTestPayment =
    role === "CONTRACT_OWNER" || role === "FINANCE_APPROVER";
  useEffect(() => {
    if (hash === demoPaymentHash)
      section.current?.scrollIntoView?.({ block: "start" });
  }, [hash]);
  return (
    <section id="demo-payment" ref={section} style={{ scrollMarginTop: 72 }}>
      <SideCard>
        <SideSection
          title={t("restore.paymentInstruction")}
          extra={<DemoTag />}
        >
          {canPay ? (
            <Space orientation="vertical">
              <Money value={amount} context="full" />
              <Typography.Text>
                {t(`workflowDemo.payment.${state}`)}
              </Typography.Text>
              {canTestPayment && state === "NONE" ? (
                <Button type="primary" onClick={() => setState("APPROVED")}>
                  {t("workflowDemo.approvePayment")}
                </Button>
              ) : null}
              {canTestPayment && state === "APPROVED" ? (
                <Button type="primary" onClick={() => setState("SENT")}>
                  {t("workflowDemo.sendPayment")}
                </Button>
              ) : null}
              {canTestPayment && state === "SENT" ? (
                <Button onClick={() => setState("NONE")}>
                  {t("workflowDemo.resetPayment")}
                </Button>
              ) : null}
            </Space>
          ) : (
            <Typography.Text type="secondary">
              {t(
                `workflowDemo.readiness.${readiness === "ready" ? "notPayable" : readiness}`,
              )}
            </Typography.Text>
          )}
        </SideSection>
      </SideCard>
    </section>
  );
}
