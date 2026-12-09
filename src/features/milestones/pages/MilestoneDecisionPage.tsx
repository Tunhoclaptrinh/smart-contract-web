import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Space } from "antd";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useParams } from "react-router-dom";
import { withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import {
  getLatestDecisionTrace,
  listRuleSets,
  milestoneActionPath,
} from "../api";
import { GuideButton } from "../components/GuideButton";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { AcceptancePanel } from "../components/AcceptancePanel";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import {
  DecisionBanner,
  DecisionTechnical,
} from "../components/DecisionBanner";
import { DecisionTrace } from "../components/DecisionTrace";
import { ExceptionPanel } from "../components/ExceptionPanel";
import { RulesPanel } from "../components/RulesPanel";
import { PaymentInstructionPanel } from "../components/PaymentInstructionPanel";
import { PaymentOrderPanel } from "../components/PaymentOrderPanel";
import {
  tv4DependencyFixtures,
  tv4WorkflowDemo,
} from "../lib/dependencyFixtures";
import { capabilities } from "../legacyApi";
import { demoPaymentHash } from "../lib/workflowDemo";
import {
  DemoPendingItems,
  MockAcceptancePanel,
  MockDecisionPanels,
  MockPaymentPanel,
} from "../components/MockWorkflowPanels";
import { listPaymentOrders } from "../paymentOrders";
import { UnavailablePanel } from "../components/UnavailablePanel";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { DecisionReadState } from "../components/DecisionReadState";
import { useLatestDecision } from "../hooks/useLatestDecision";
import { useMilestoneRef } from "../hooks/useMilestoneRef";
import { traceMatchesEvaluation } from "../lib/decision";

/** The restored read-only decision frame uses execution IDs without inventing a mapping. */
function MilestoneDecisionPage() {
  const { t } = useTranslation("milestones");
  const params = useParams();
  const { hash } = useLocation();
  const contractId = params.contractId ?? "";
  const sequence = Number(params.milestoneNo);
  const reference = useMilestoneRef(contractId, sequence);
  const decision = useLatestDecision(reference.milestoneId);
  const evaluation = decision.data ?? undefined;
  const milestone = reference.milestone;
  const closed = reference.contract?.lifecycle === "CLOSED";
  const showDemo =
    tv4WorkflowDemo && !!milestone && !reference.execution.isError;
  const awaitingDecision = decision.permitted && decision.isPending;
  const mockDecision = showDemo && !evaluation && !awaitingDecision;
  const mockPayment = showDemo && !capabilities.paymentInstruction;
  const fixtureOrder = useQuery({
    queryKey: ["payment-orders", "dependency-fixture", reference.milestoneId],
    enabled: tv4DependencyFixtures && !!reference.milestoneId,
    queryFn: ({ signal }) =>
      listPaymentOrders({ milestoneId: reference.milestoneId }, signal),
  }).data?.items[0];
  const trace = useQuery({
    queryKey: [
      "decision-trace",
      reference.milestoneId,
      evaluation?.evaluationId,
    ],
    queryFn: ({ signal }) =>
      getLatestDecisionTrace(reference.milestoneId!, signal),
    enabled: decision.permitted && !!evaluation,
    retry: false,
  });
  const catalog = useQuery({
    queryKey: ["decision-rule-sets"],
    queryFn: ({ signal }) => listRuleSets(signal),
    enabled: decision.permitted && !!evaluation,
    retry: false,
    staleTime: 30_000,
  });
  const consistent =
    evaluation && trace.data && traceMatchesEvaluation(trace.data, evaluation);
  const currentTrace = consistent ? trace.data : undefined;
  const refresh = () => {
    if (!decision.permitted) return;
    void decision.refetch();
    void trace.refetch();
  };
  const state = (
    <DecisionReadState
      denied={!decision.permitted}
      pending={
        reference.execution.isPending ||
        (!!reference.milestoneId && decision.isPending)
      }
      error={reference.execution.error ?? decision.error}
      empty={decision.isSuccess && decision.data === null}
      retry={
        reference.execution.isError
          ? () => void reference.execution.refetch()
          : decision.permitted
            ? () => void decision.refetch()
            : undefined
      }
    />
  );
  const placeholder = (
    <span>
      {decision.isSuccess && decision.data === null
        ? t("liveDecision.notEvaluated")
        : t("liveDecision.missingValue")}
    </span>
  );
  return (
    <AppPage
      extra={<GuideButton topic="tasks" />}
      active="contracts"
      breadcrumb={[
        {
          label: contractId,
          to: `/execution/contracts/${encodeURIComponent(contractId)}`,
        },
        {
          label: reference.milestone
            ? t("decision.breadcrumb", {
                no: sequence,
                name: reference.milestone.name,
              })
            : String(sequence),
        },
      ]}
    >
      <ContractSideLayout
        contractId={contractId}
        nav={
          reference.milestone ? (
            <MilestoneJourney
              milestone={reference.milestone}
              contract={reference.contract}
              evaluation={evaluation}
              order={fixtureOrder}
              demo={
                showDemo && !awaitingDecision
                  ? { decision: mockDecision, payment: mockPayment, closed }
                  : undefined
              }
              current={
                mockPayment && hash === demoPaymentHash ? "payment" : "decision"
              }
            />
          ) : undefined
        }
      >
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          {tv4DependencyFixtures && (
            <Alert
              type="info"
              showIcon
              title={t("execution:dependencyFixtureNotice")}
            />
          )}
          {showDemo ? (
            <Alert
              type="info"
              showIcon
              title={t("workflowDemo.title")}
              description={t("workflowDemo.description")}
            />
          ) : null}
          {fixtureOrder ? (
            <SideCard>
              <SideSection title={t("restore.paymentInstruction")}>
                <PaymentOrderPanel order={fixtureOrder} />
                <Link
                  to={`/approvals?order=${encodeURIComponent(fixtureOrder.id)}`}
                >
                  {t("payment.list.open")}
                </Link>
              </SideSection>
            </SideCard>
          ) : mockPayment && milestone ? (
            awaitingDecision ? null : (
              <MockPaymentPanel
                milestone={milestone}
                closed={closed}
                evaluation={evaluation}
              />
            )
          ) : (
            <PaymentInstructionPanel />
          )}
          <SideCard>
            {mockDecision ? null : state}
            {reference.settled &&
            !reference.milestone &&
            !reference.execution.isError ? (
              <Alert type="info" title={t("liveDecision.milestoneMissing")} />
            ) : null}
            {evaluation && reference.milestone ? (
              <DecisionBanner
                evaluation={evaluation}
                milestone={reference.milestone}
              />
            ) : null}
            {evaluation?.facts.issues?.length ||
            evaluation?.facts.notes?.length ? (
              <Alert
                type="warning"
                showIcon
                title={t("decision.issues")}
                description={[
                  ...(evaluation.facts.issues ?? []),
                  ...(evaluation.facts.notes ?? []),
                ].join(" · ")}
              />
            ) : null}
            {showDemo && milestone ? (
              <DemoPendingItems milestone={milestone} />
            ) : (
              <UnavailablePanel
                titleKey="restore.pending"
                featureKey="decisionPending"
              />
            )}
            {showDemo && milestone && !reference.contract?.binding ? (
              <MockAcceptancePanel milestone={milestone} closed={closed} />
            ) : (
              <AcceptancePanel
                milestoneId={
                  reference.contract?.binding ? milestone?.id : undefined
                }
              />
            )}
            {mockDecision && milestone ? (
              <MockDecisionPanels milestone={milestone} closed={closed} />
            ) : (
              <>
                <ConditionsPanel
                  evaluation={evaluation}
                  items={reference.milestone?.pending}
                  placeholder={placeholder}
                />
                {evaluation ? (
                  <DecisionReadState error={trace.error} retry={refresh} />
                ) : null}
                <AmountsPanel
                  evaluation={evaluation}
                  trace={currentTrace}
                  milestone={reference.milestone}
                  placeholder={placeholder}
                />
                {evaluation ? (
                  <DecisionReadState
                    error={catalog.error}
                    retry={() => {
                      if (decision.permitted) void catalog.refetch();
                    }}
                  />
                ) : null}
                <RulesPanel
                  evaluation={evaluation}
                  trace={currentTrace}
                  versions={catalog.data}
                  placeholder={placeholder}
                />
                {evaluation ? (
                  <DecisionTechnical evaluation={evaluation} />
                ) : null}
              </>
            )}
          </SideCard>
          {reference.milestone ? (
            <Link to={milestoneActionPath(reference.milestone.id)}>
              {t("execution:openWorkspace")}
            </Link>
          ) : null}
          {milestone ? (
            <ExceptionPanel key={milestone.id} milestoneId={milestone.id} />
          ) : null}
          {mockDecision ? null : (
            <DecisionTrace
              contractId={contractId}
              sequence={sequence}
              evaluation={evaluation}
              trace={currentTrace}
              state={
                !evaluation ? (
                  state
                ) : (
                  <>
                    <DecisionReadState
                      error={trace.error}
                      pending={!!evaluation && trace.isPending}
                      retry={refresh}
                    />
                    {trace.data && evaluation && !consistent ? (
                      <Alert
                        type="warning"
                        showIcon
                        title={t("liveDecision.changed")}
                        action={
                          <Button onClick={refresh}>
                            {t("common:common.retry")}
                          </Button>
                        }
                      />
                    ) : null}
                  </>
                )
              }
            />
          )}
        </Space>
      </ContractSideLayout>
    </AppPage>
  );
}

export default withPermission(MilestoneDecisionPage, "contracts:read");
