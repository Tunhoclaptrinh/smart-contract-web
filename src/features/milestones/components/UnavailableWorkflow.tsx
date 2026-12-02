import { GuideButton } from "./GuideButton";
import { useQuery } from "@tanstack/react-query";
import { Space } from "antd";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AppPage } from "@/shared/layout/AppPage";
import { SideCard } from "@/shared/ui/SidePanel";
import { PageState } from "@/shared/ui/PageState";
import { executionQuery, milestoneActionPath } from "../api";
import { ContractSideLayout } from "./ContractSideLayout";
import { MilestoneJourney } from "./MilestoneJourney";
import { DecisionBanner } from "./DecisionBanner";
import { DecisionTrace } from "./DecisionTrace";
import { ConditionsPanel } from "./ConditionsPanel";
import { AmountsPanel } from "./AmountsPanel";
import { RulesPanel } from "./RulesPanel";
import { AcceptancePanel } from "./AcceptancePanel";
import { PaymentInstructionPanel } from "./PaymentInstructionPanel";
import { UnavailablePanel } from "./UnavailablePanel";
export function UnavailableWorkflow({
  contractId,
  sequence,
  mode,
}: {
  contractId: string;
  sequence: number;
  mode: "decision" | "approval";
}) {
  const { t } = useTranslation("milestones");
  const view = useQuery({
    ...executionQuery(contractId),
    enabled: !!contractId,
  });
  const milestone = view.data?.milestones.find(
    (row) => row.sequence === sequence,
  );
  return (
    <AppPage
      extra={<GuideButton topic="tasks" />}
      active="execution"
      breadcrumb={[
        {
          label: contractId || t("execution:contract"),
          to: contractId
            ? `/execution/contracts/${encodeURIComponent(contractId)}`
            : "/execution/contracts",
        },
        {
          label: t(
            mode === "decision" ? "restore.decisionTitle" : "approve.pageTitle",
          ),
        },
      ]}
    >
      <ContractSideLayout
        contractId={contractId}
        nav={
          milestone ? (
            <MilestoneJourney milestone={milestone} current={mode} />
          ) : undefined
        }
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <PaymentInstructionPanel />
          <SideCard>
            <DecisionBanner />
            <UnavailablePanel
              titleKey="restore.pending"
              featureKey="decision"
            />
            <AcceptancePanel />
            <ConditionsPanel items={milestone?.pending} />
            <AmountsPanel milestone={milestone} />
            <RulesPanel />
          </SideCard>
          {view.isError && (
            <PageState kind="error" onRetry={() => void view.refetch()} />
          )}
          {milestone && (
            <Link to={milestoneActionPath(milestone.id)}>
              {t("execution:openWorkspace")}
            </Link>
          )}
          <DecisionTrace
            contractId={contractId}
            sequence={sequence}
            milestoneId={milestone?.id}
          />
        </Space>
      </ContractSideLayout>
    </AppPage>
  );
}
