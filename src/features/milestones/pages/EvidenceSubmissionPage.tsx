import { useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Space, Tag } from "antd";
import { ApiError } from "@scw/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Can, usePermission, withPermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { PageState } from "@/shared/ui/PageState";
import { SideCard, SideSection } from "@/shared/ui/SidePanel";
import {
  approveMilestone,
  executionPath,
  executionQuery,
  getMilestone,
  listEvidence,
  milestoneDecisionPath,
  refreshWorkflow,
  rejectMilestone,
  submitEvidence,
  type EvidenceInput,
  type Milestone,
} from "../api";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import { EvidenceViewer } from "../components/EvidenceViewer";
import { InvoiceFormModal } from "../components/InvoiceFormModal";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { tv4WorkflowDemo } from "../lib/dependencyFixtures";
import { demoPaymentHash, demoPaymentReadiness } from "../lib/workflowDemo";
import { capabilities } from "../legacyApi";
import { EvidenceSlot, type EvidenceDraft } from "./EvidenceSlot";
import "../i18n";
import styles from "./EvidenceSubmissionPage.module.css";

export const evidenceOptions = (milestone: Milestone, side?: string) => [
  ...new Set(
    milestone.pending.flatMap((item) =>
      item.kind === "EVIDENCE" &&
      item.state === "BLOCKING" &&
      item.subject &&
      (!side || item.side === side)
        ? [item.subject]
        : [],
    ),
  ),
];

async function fileMetadata(
  file: File,
): Promise<Pick<EvidenceInput, "fileName" | "sha256" | "mediaType">> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer(),
  );
  return {
    fileName: file.name,
    sha256: Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
    ...(file.type && { mediaType: file.type }),
  };
}

function EvidenceSubmissionPage() {
  const { t } = useTranslation(["execution", "domain", "milestones"]);
  const { milestoneId, contractId = "", no } = useParams();
  const execution = useQuery({
    ...executionQuery(contractId),
    enabled: !!contractId,
  });
  const direct = useQuery({
    queryKey: ["execution-milestone", milestoneId],
    queryFn: ({ signal }) => getMilestone(milestoneId ?? "", signal),
    enabled: !!milestoneId,
  });
  const result = milestoneId ? direct : execution;
  const milestone = milestoneId
    ? direct.data
    : execution.data?.milestones.find((item) => String(item.sequence) === no);
  return (
    <AppPage
      active="executionTasks"
      breadcrumb={[
        { label: t("tasks"), to: "/tasks" },
        ...(milestone
          ? [{ label: t("contract"), to: executionPath(milestone.contractId) }]
          : []),
        {
          label: milestone
            ? `${milestone.sequence}. ${t(`domain:milestoneType.${milestone.name}`, { defaultValue: milestone.name })}`
            : t("actionWorkspace"),
        },
      ]}
    >
      {result.isPending && <PageState kind="loading" />}
      {result.isError && (
        <PageState
          kind={
            result.error instanceof ApiError && result.error.status === 404
              ? "notFound"
              : "error"
          }
          onRetry={() => void result.refetch()}
        />
      )}
      {result.isSuccess &&
        (milestone ? (
          <EvidenceWorkspace key={milestone.id} milestone={milestone} />
        ) : (
          <PageState kind="notFound" />
        ))}
    </AppPage>
  );
}

function EvidenceWorkspace({ milestone }: { milestone: Milestone }) {
  const { t } = useTranslation(["execution", "domain", "milestones"]);
  const { hash } = useLocation();
  const navigate = useNavigate();
  const approvalSection = useRef<HTMLDivElement>(null);
  const { user } = useSession();
  const client = useQueryClient();
  const canSubmit = usePermission("evidence:submit");
  const side =
    user?.role === "SUPPLIER"
      ? "SUPPLIER"
      : user?.role === "LEGAL_REVIEWER"
        ? "BUYER"
        : undefined;
  const options = canSubmit && side ? evidenceOptions(milestone, side) : [];
  const locked = ["COMPLETED", "REJECTED", "PAYMENT_REQUESTED"].includes(
    milestone.status,
  );
  const mayApprove =
    !locked &&
    milestone.status === "WAITING_APPROVAL" &&
    milestone.pending.some(
      (item) =>
        item.kind === "APPROVAL" &&
        item.state === "BLOCKING" &&
        item.subject === user?.role,
    );
  const demoPaymentReady =
    tv4WorkflowDemo &&
    !capabilities.paymentInstruction &&
    demoPaymentReadiness(milestone, false) === "ready";
  useEffect(() => {
    if (hash === "#approval" && !locked) {
      approvalSection.current?.scrollIntoView?.({ block: "start" });
    }
  }, [hash, locked]);
  const [search] = useSearchParams();
  const [drafts, setDrafts] = useState<Record<string, EvidenceDraft>>({});
  const [invoiceFile, setInvoiceFile] = useState<File>();
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  }>();
  const ready = Object.entries(drafts).filter(([eventType]) =>
    options.includes(eventType),
  );
  const remove = (eventType: string) =>
    setDrafts((existing) =>
      Object.fromEntries(
        Object.entries(existing).filter(([key]) => key !== eventType),
      ),
    );
  const recorded = useQuery({
    queryKey: ["milestone-evidence", milestone.id],
    queryFn: ({ signal }) => listEvidence(milestone.id, signal),
  });
  const errorText = (error: unknown) =>
    error instanceof ApiError
      ? t(`errors.${error.code}`, { defaultValue: t("actionUnexpectedError") })
      : t("actionUnexpectedError");
  const submission = useMutation({
    mutationFn: async (items: [string, EvidenceDraft][]) => {
      for (const [eventType, { file, invoice }] of items) {
        await submitEvidence(milestone.id, {
          eventType,
          ...(await fileMetadata(file)),
          ...(invoice && { invoice }),
        });
        remove(eventType);
      }
    },
    onSuccess: () =>
      setFeedback({ type: "success", text: t("actionSubmitted") }),
    onSettled: () => refreshWorkflow(client),
  });
  const vote = useMutation({
    mutationFn: (kind: "approve" | "reject") =>
      kind === "approve"
        ? approveMilestone(milestone.id, note.trim() || undefined)
        : rejectMilestone(milestone.id, note.trim()),
    onSuccess: async (_result, kind) => {
      setNote("");
      setFeedback({
        type: "success",
        text: t(kind === "approve" ? "actionApproved" : "actionRejected"),
      });
      await refreshWorkflow(client);
    },
    onError: (error) => setFeedback({ type: "error", text: errorText(error) }),
  });
  const choose = (eventType: string, file: File) => {
    submission.reset();
    setFeedback(undefined);
    if (eventType === "INVOICE") {
      setInvoiceFile(file);
      return;
    }
    setDrafts((existing) => ({ ...existing, [eventType]: { file } }));
  };

  return (
    <ContractSideLayout
      contractId={milestone.contractId}
      context={
        <>
          {milestone.contractId}
          {side && <> · {t(`domain:side.${side}`)}</>}
        </>
      }
      nav={
        <MilestoneJourney
          milestone={milestone}
          current={hash === "#approval" ? "approval" : "evidence"}
        />
      }
    >
      <SideCard>
        {feedback && (
          <Alert type={feedback.type} showIcon title={feedback.text} />
        )}
        {submission.isError && (
          <Alert type="error" showIcon title={errorText(submission.error)} />
        )}
        <SideSection title={t("milestones:submit.required.title")}>
          <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
            {milestone.pending
              .filter((item) => item.kind === "EVIDENCE" && item.subject)
              .map((item) => (
                <EvidenceSlot
                  key={item.key}
                  item={item}
                  draft={
                    options.includes(item.subject ?? "")
                      ? drafts[item.subject ?? ""]
                      : undefined
                  }
                  showSide={item.side !== side}
                  enabled={!locked && options.includes(item.subject ?? "")}
                  busy={submission.isPending}
                  focused={search.get("type") === item.subject}
                  label={
                    options.length === 1 ? t("chooseEvidenceFile") : undefined
                  }
                  onPick={(file) => choose(item.subject ?? "", file)}
                  onRemove={() => remove(item.subject ?? "")}
                />
              ))}
            {(locked || !options.length) && (
              <Alert
                type="info"
                showIcon
                title={t(
                  locked ? "errors.MILESTONE_LOCKED" : "noEvidenceToSubmit",
                )}
              />
            )}
            {!!options.length && !locked && (
              <Alert type="info" showIcon title={t("evidenceMetadataOnly")} />
            )}
          </Space>
          <InvoiceFormModal
            open={!!invoiceFile}
            plannedVnd={milestone.plannedVnd}
            pending={false}
            submitLabel={t("milestones:invoice.form.submit")}
            onCancel={() => setInvoiceFile(undefined)}
            onSubmit={(invoice) => {
              if (invoiceFile)
                setDrafts((existing) => ({
                  ...existing,
                  INVOICE: { file: invoiceFile, invoice },
                }));
              setInvoiceFile(undefined);
            }}
          />
        </SideSection>
        <SideSection title={t("recordedEvidence")}>
          {recorded.isPending && <PageState kind="loading" />}
          {recorded.isError && (
            <PageState kind="error" onRetry={() => void recorded.refetch()} />
          )}
          {recorded.data && (
            <Space orientation="vertical" style={{ width: "100%" }}>
              <EvidenceViewer records={recorded.data} />
            </Space>
          )}
        </SideSection>
        <Can permission="approvals:vote">
          {!locked && (
            <div
              id="approval"
              ref={approvalSection}
              style={{ scrollMarginTop: 72 }}
            >
              <SideSection title={t("approvalTitle")}>
                <Space orientation="vertical" style={{ width: "100%" }}>
                  {demoPaymentReady && (
                    <Can permission="contracts:read">
                      <Alert
                        type="success"
                        showIcon
                        title={t("milestones:workflowDemo.approvalComplete")}
                        description={
                          <Button
                            type="primary"
                            onClick={() =>
                              navigate(
                                `${milestoneDecisionPath(milestone.contractId, milestone.sequence)}${demoPaymentHash}`,
                              )
                            }
                          >
                            {t("milestones:workflowDemo.openPayment")}
                          </Button>
                        }
                      />
                    </Can>
                  )}
                  <Input.TextArea
                    aria-label={t("note")}
                    placeholder={t("note")}
                    maxLength={4000}
                    rows={3}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                  <div className={styles.actions}>
                    <Button
                      danger
                      disabled={!note.trim() || vote.isPending}
                      loading={vote.isPending && vote.variables === "reject"}
                      onClick={() => vote.mutate("reject")}
                    >
                      {t("reject")}
                    </Button>
                    <Button
                      type="primary"
                      disabled={!mayApprove || vote.isPending}
                      loading={vote.isPending && vote.variables === "approve"}
                      onClick={() => vote.mutate("approve")}
                    >
                      {t("approve")}
                    </Button>
                  </div>
                </Space>
              </SideSection>
            </div>
          )}
        </Can>
        <SideSection title={t("status.title")}>
          <Tag>{t(`status.${milestone.status}`)}</Tag>
        </SideSection>
        <AmountsPanel milestone={milestone} />
        <ConditionsPanel items={milestone.pending} />
        <SideSection>
          <div className={styles.actions}>
            <Link to="/tasks">{t("milestones:submit.later")}</Link>
            <Button
              type="primary"
              disabled={!ready.length || locked}
              loading={submission.isPending}
              onClick={() => {
                setFeedback(undefined);
                submission.mutate(ready);
              }}
            >
              {ready.length > 1
                ? t("milestones:submit.submit", { count: ready.length })
                : t("submitEvidence")}
            </Button>
          </div>
        </SideSection>
      </SideCard>
    </ContractSideLayout>
  );
}

export default withPermission(EvidenceSubmissionPage, "contracts:read");
