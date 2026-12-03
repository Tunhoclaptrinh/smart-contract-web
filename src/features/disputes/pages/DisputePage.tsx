import { useState } from "react";
import { useParams } from "react-router-dom";
import { Alert } from "antd";
import { ApiError } from "@scw/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { usePermission, withPermission } from "@/shared/auth/Can";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { SideCard } from "@/shared/ui/SidePanel";
import {
  executionPath,
  executionQuery,
  openDispute,
  refreshWorkflow,
  resolveDispute,
  type Execution,
  type Milestone,
} from "@/features/milestones/api";
import { AmountsPanel } from "@/features/milestones/components/AmountsPanel";
import { MilestoneJourney } from "@/features/milestones/components/MilestoneJourney";
import { ContractSideLayout } from "@/features/milestones/components/ContractSideLayout";
import { listDisputes } from "../api";
import { DecisionPanel } from "../components/DecisionPanel";
import { SubmissionPanel } from "../components/SubmissionPanel";

function DisputePage() {
  const { t } = useTranslation(["execution", "domain"]);
  const { contractId = "", no } = useParams();
  const query = useQuery(executionQuery(contractId));
  const milestone = query.data?.milestones.find(
    (item) => String(item.sequence) === no,
  );
  return (
    <AppPage
      active="execution"
      breadcrumb={[
        {
          label: query.data?.contract.code ?? t("contract"),
          to: executionPath(contractId),
        },
        {
          label: milestone
            ? `${t("disputes.title")} · ${t("domain:milestoneNo", { no: milestone.sequence })}`
            : t("disputes.title"),
        },
      ]}
    >
      {query.isPending && <PageState kind="loading" />}
      {query.isError && (
        <PageState
          kind={
            query.error instanceof ApiError && query.error.status === 404
              ? "notFound"
              : "error"
          }
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isSuccess &&
        (milestone ? (
          <DisputeWorkspace
            key={milestone.id}
            milestone={milestone}
            contract={query.data.contract}
          />
        ) : (
          <PageState kind="notFound" />
        ))}
    </AppPage>
  );
}

function DisputeWorkspace({
  milestone,
  contract,
}: {
  milestone: Milestone;
  contract: Execution;
}) {
  const { t } = useTranslation(["execution", "domain"]);
  const client = useQueryClient();
  const canOpen = usePermission("disputes:open");
  const canResolve = usePermission("disputes:resolve");
  const [success, setSuccess] = useState("");
  const [resolutionRevision, setResolutionRevision] = useState(0);
  const query = useQuery({
    queryKey: ["milestone-disputes", milestone.id],
    queryFn: ({ signal }) => listDisputes(milestone.id, signal),
  });
  const open = query.data?.find((item) => item.status === "OPEN");
  const create = useMutation({
    mutationFn: (note: string) => openDispute(milestone.id, note),
    onSuccess: async () => {
      setSuccess(t("disputeOpened"));
      await refreshWorkflow(client);
    },
  });
  const resolve = useMutation({
    mutationFn: (data: {
      id: string;
      note: string;
      option: "RESOLVE" | "REQUEST_INFO";
    }) => {
      const { id, ...input } = data;
      return resolveDispute(id, input);
    },
    onSuccess: async (_receipt, { option }) => {
      setSuccess(
        t(
          option === "RESOLVE" ? "disputes.resolved" : "disputes.infoRequested",
        ),
      );
      setResolutionRevision((revision) => revision + 1);
      await refreshWorkflow(client);
    },
  });
  const error = create.error ?? resolve.error;
  const locked = ["COMPLETED", "REJECTED", "PAYMENT_REQUESTED"].includes(
    milestone.status,
  );

  return (
    <ContractSideLayout
      contractId={contract.id}
      context={[contract.title, contract.supplier?.name]
        .filter(Boolean)
        .join(" · ")}
      nav={<MilestoneJourney milestone={milestone} current="dispute" />}
    >
      {error && (
        <Alert
          type="error"
          showIcon
          title={
            error instanceof ApiError
              ? t(`errors.${error.code}`, {
                  defaultValue: t("actionUnexpectedError"),
                })
              : t("actionUnexpectedError")
          }
        />
      )}
      {!error && success && <Alert type="success" showIcon title={success} />}

      <SideCard>
        {query.isPending && <PageState kind="loading" />}
        {query.isError && (
          <PageState kind="error" onRetry={() => void query.refetch()} />
        )}
        {query.data && (
          <SubmissionPanel
            disputes={query.data}
            canOpen={canOpen && !open && !locked}
            pending={create.isPending}
            onSubmit={(note) => {
              resolve.reset();
              create.mutate(note);
            }}
          />
        )}
        {open && canResolve && !locked && (
          <DecisionPanel
            key={`${open.id}-${resolutionRevision}`}
            pending={resolve.isPending}
            onSubmit={(data) => {
              create.reset();
              resolve.mutate({ id: open.id, ...data });
            }}
          />
        )}
      </SideCard>
      <SideCard>
        <AmountsPanel milestone={milestone} />
        <AmountsPanel milestone={milestone} />
      </SideCard>
    </ContractSideLayout>
  );
}

export default withPermission(DisputePage, ["contracts:read", "disputes:read"]);
