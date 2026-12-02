import { GuideButton } from "../components/GuideButton";
import { formatMoney } from "@/shared/lib/format";
import { withPermission } from "@/shared/auth/Can";
import { capabilities } from "../legacyApi";
import { UnavailableWorkflow } from "../components/UnavailableWorkflow";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App as AntApp, Space } from "antd";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import type { MilestoneDetail } from "../types";
import { getMilestoneDetail, transferToAccounting } from "../legacyApi";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDecimalString } from "@/shared/lib/format";
import { PageState } from "@/shared/ui/PageState";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { SideCard } from "@/shared/ui/SidePanel";
import { AcceptancePanel } from "../components/AcceptancePanel";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import {
  DecisionBanner,
  DecisionTechnical,
} from "../components/DecisionBanner";
import { DecisionTrace } from "../components/DecisionTrace";
import { RulesPanel } from "../components/RulesPanel";
import { useApiErrorMessage } from "../hooks/useApiErrorMessage";
import { PaymentInstructionPanel } from "../components/PaymentInstructionPanel";
import { PendingPanel } from "../components/PendingItems";
import { WorkflowJourney as MilestoneJourney } from "../components/WorkflowJourney";

/** Milestone decision with its full trace: rule, facts, events, amounts and status history (spec 14.5). */
function MilestoneDecisionPage() {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const params = useParams();
  const contractId = params.contractId ?? "";
  const sequence = Number(params.milestoneNo);
  const view = useQuery({
    queryKey: ["milestones", "decision", contractId, sequence],
    queryFn: () => getMilestoneDetail(contractId, sequence),
    enabled: capabilities.decisionDetail,
  });
  const data = view.data;
  if (!capabilities.decisionDetail)
    return (
      <UnavailableWorkflow
        contractId={contractId}
        sequence={sequence}
        mode="decision"
      />
    );
  return (
    <AppPage
      extra={<GuideButton topic="tasks" />}
      active="contracts"
      breadcrumb={[
        { label: contractId, to: `/contracts/${contractId}` },
        {
          label: data
            ? t("decision.breadcrumb", {
                no: sequence,
                name: td(`milestoneType.${data.milestone.type}`),
              })
            : String(sequence),
        },
      ]}
    >
      {view.isPending ? <PageState kind="loading" /> : null}
      {view.isError ? (
        <PageState kind="error" onRetry={() => void view.refetch()} />
      ) : null}
      {data ? <DecisionContent data={data} /> : null}
    </AppPage>
  );
}

function DecisionContent({ data }: { data: MilestoneDetail }) {
  const { t } = useTranslation("milestones");
  const { t: td } = useTranslation("domain");
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { contract, milestone, evaluation, money } = data;
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["milestones"] });
  const failed = useApiErrorMessage();
  const transfer = useMutation({
    mutationFn: () =>
      transferToAccounting({
        contractId: contract.id,
        sequence: milestone.sequence,
      }),
    onSuccess: async () => {
      message.success(t("decision.transferred"));
      await refresh();
    },
    onError: failed,
  });
  // Approving the instruction sends money to the gateway: restate what leaves, from whom, to whom.
  const confirmTransfer = () => {
    const instruction = data.instruction;
    void modal.confirm({
      title: t("decision.transferConfirm.title"),
      content: instruction
        ? t("decision.transferConfirm.body", {
            no: milestone.sequence,
            decision: td(`decision.${instruction.decision}`),
            amount: formatDecimalString(
              instruction.totalVnd ?? instruction.amountVnd,
            ),
            payer: instruction.payer.name,
            payee: instruction.payee.name,
          })
        : t("decision.transferConfirm.bodyShort", {
            no: milestone.sequence,
            amount: formatMoney(evaluation.payableVnd, "full"),
          }),
      okText: t("decision.transferConfirm.submit"),
      cancelText: t("decision.transferConfirm.cancel"),
      // A failed send is reported by the mutation itself; the dialog closes either way.
      onOk: () => transfer.mutateAsync().catch(() => undefined),
    });
  };

  return (
    <ContractSideLayout
      contractId={contract.id}
      nav={
        <MilestoneJourney
          contractId={contract.id}
          sequence={milestone.sequence}
          current="decision"
        />
      }
    >
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <PaymentInstructionPanel data={data} />
        {evaluation.issues.length || evaluation.notes.length ? (
          <Alert
            type="warning"
            showIcon
            title={t("decision.issues")}
            description={[...evaluation.issues, ...evaluation.notes].join(
              " · ",
            )}
          />
        ) : null}

        <SideCard>
          <DecisionBanner
            data={data}
            transferring={transfer.isPending}
            onTransfer={confirmTransfer}
          />
          <PendingPanel data={data} onTransfer={confirmTransfer} />
          <AcceptancePanel data={data} onChanged={refresh} />
          <ConditionsPanel data={data} />
          <AmountsPanel money={money} />
          <RulesPanel data={data} />
          <DecisionTechnical data={data} />
        </SideCard>
        <DecisionTrace data={data} onChanged={refresh} />
      </Space>
    </ContractSideLayout>
  );
}

export default withPermission(MilestoneDecisionPage, "contracts:read");
