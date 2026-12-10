import { useEffect, useRef, useState } from "react";
import { Alert, Button, Input, Space, Tag } from "antd";
import { ApiError } from "@scw/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Can, usePermission, withPermission } from "@/shared/auth/Can";
import { useSession } from "@/shared/auth/session";
import { AppPage } from "@/shared/layout/AppPage";
import { formatDate } from "@/shared/lib/format";
import { DecisionTag } from "@/shared/ui/DomainTags";
import { Money } from "@/shared/ui/Money";
import { PageState } from "@/shared/ui/PageState";
import { KeyFigures, SideCard, SideSection } from "@/shared/ui/SidePanel";
import {
  approveMilestone,
  executionPath,
  executionQuery,
  getEvidencePreview,
  getMilestone,
  listEvidence,
  milestoneApprovalPath,
  milestoneDecisionPath,
  milestoneProcessing,
  refreshWorkflow,
  rejectMilestone,
  submitEvidence,
  submitEvidenceBatch,
  uploadEvidenceDocument,
  type EvidenceInput,
  type Milestone,
} from "../api";
import { AmountsPanel } from "../components/AmountsPanel";
import { ConditionsPanel } from "../components/ConditionsPanel";
import { EvidenceViewer } from "../components/EvidenceViewer";
import { AcceptancePanel } from "../components/AcceptancePanel";
import { InvoiceFormModal } from "../components/InvoiceFormModal";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { ContractSideLayout } from "../components/ContractSideLayout";
import { GuideButton } from "../components/GuideButton";
import { tv4WorkflowDemo } from "../lib/dependencyFixtures";
import { demoPaymentHash, demoPaymentReadiness } from "../lib/workflowDemo";
import { capabilities } from "../legacyApi";
import { EvidenceSlot, type EvidenceDraft } from "./EvidenceSlot";
import "../i18n";
import styles from "./EvidenceSubmissionPage.module.css";

export const evidenceOptions = (milestone: Milestone, side?: string) => [
  ...new Set(
    milestone.pending.flatMap((item) =>
      ["EVIDENCE", "UNAUTHORIZED"].includes(item.kind) &&
      item.state === "BLOCKING" &&
      item.subject &&
      (!side || item.side === side)
        ? [item.subject]
        : [],
    ),
  ),
];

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
    refetchInterval: ({ state }) =>
      milestoneProcessing(state.data) ? 1800 : false,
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
            ? t("milestones:submit.title", {
                no: milestone.sequence,
                name: t(
                  `domain:milestoneType.${milestone.type ?? milestone.name}`,
                  { defaultValue: milestone.name },
                ),
              })
            : t("actionWorkspace"),
        },
      ]}
      extra={<GuideButton topic="tasks" />}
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
  const mayReadApprovals = usePermission("approvals:read");
  const side =
    user?.role === "SUPPLIER"
      ? "SUPPLIER"
      : user?.role === "LEGAL_REVIEWER"
        ? "BUYER"
        : undefined;
  const options = canSubmit && side ? evidenceOptions(milestone, side) : [];
  const locked = [
    "COMPLETED",
    "PAID_WITH_PENALTY",
    "REJECTED",
    "PAYMENT_REQUESTED",
  ].includes(milestone.status);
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
    if (hash === "#approval" && mayReadApprovals) {
      void navigate(
        milestoneApprovalPath(milestone.contractId, milestone.sequence),
        { replace: true },
      );
      return;
    }
    if (hash === "#approval" && !locked) {
      approvalSection.current?.scrollIntoView?.({ block: "start" });
    }
  }, [
    hash,
    locked,
    mayReadApprovals,
    milestone.contractId,
    milestone.sequence,
    navigate,
  ]);
  const [search] = useSearchParams();
  const [drafts, setDrafts] = useState<Record<string, EvidenceDraft>>({});
  const [attachments, setAttachments] = useState<EvidenceDraft[]>([]);
  const [invoiceFile, setInvoiceFile] = useState<File>();
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  }>();
  const ready = Object.entries(drafts).filter(([eventType]) =>
    options.includes(eventType),
  );
  const eventTypes = ready
    .map(([type]) => type)
    .sort()
    .join(",");
  const { data: preview } = useQuery({
    queryKey: [
      "evidence-preview",
      user?.id,
      milestone.id,
      eventTypes,
      milestone.evaluation?.evaluationId,
    ],
    queryFn: ({ signal }) =>
      getEvidencePreview(milestone.id, eventTypes, signal),
    enabled: !!eventTypes && !!milestone.evaluation && !locked,
    retry: false,
  });
  const remove = (eventType: string) =>
    setDrafts((existing) =>
      Object.fromEntries(
        Object.entries(existing).filter(([key]) => key !== eventType),
      ),
    );
  const recorded = useQuery({
    queryKey: ["milestone-evidence", milestone.id],
    queryFn: ({ signal }) => listEvidence(milestone.id, signal),
    refetchInterval: ({ state }) =>
      state.data?.some(
        ({ verificationStatus }) => verificationStatus === "VERIFYING",
      )
        ? 1800
        : false,
  });
  const errorText = (error: unknown) =>
    error instanceof ApiError
      ? t(`errors.${error.code}`, { defaultValue: t("actionUnexpectedError") })
      : t("actionUnexpectedError");
  const submission = useMutation({
    mutationFn: async (draftBatch: [string, EvidenceDraft][]) => {
      const items: EvidenceInput[] = [];
      for (const [eventType, { file, invoice }] of draftBatch) {
        const document = await uploadEvidenceDocument(
          milestone.id,
          eventType,
          file,
        );
        items.push({
          eventType,
          documentId: document.id,
          fileName: document.name,
          sha256: document.sha256,
          mediaType: document.mediaType,
          ...(invoice && { invoice }),
        });
      }
      if (items.length === 1) await submitEvidence(milestone.id, items[0]);
      else await submitEvidenceBatch(milestone.id, items);
    },
    onSuccess: (_, submitted) => {
      setDrafts((existing) =>
        Object.fromEntries(
          Object.entries(existing).filter(
            ([key]) => !submitted.some(([type]) => type === key),
          ),
        ),
      );
      setAttachments([]);
      setFeedback({ type: "success", text: t("evidenceBatchReceived") });
    },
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
        {milestone.evaluation && (
          <AcceptancePanel
            milestoneId={milestone.id}
            verifying={milestone.pending.some(
              ({ kind, state }) => kind === "EVIDENCE" && state === "WAITING",
            )}
          />
        )}
        {feedback && (
          <Alert type={feedback.type} showIcon title={feedback.text} />
        )}
        {submission.isError && (
          <Alert type="error" showIcon title={errorText(submission.error)} />
        )}
        <SideSection title={t("milestones:submit.required.title")}>
          {milestone.dueDate && (
            <p className={styles.penaltyLine}>
              {t("milestones:conditionLine.due", {
                due: formatDate(milestone.dueDate),
                defaultValue: `${t("due")} ${formatDate(milestone.dueDate)}`,
              })}
            </p>
          )}
          <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
            {milestone.pending
              .filter(
                (item) =>
                  ["EVIDENCE", "UNAUTHORIZED"].includes(item.kind) &&
                  item.subject,
              )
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
                  locked
                    ? "errors.MILESTONE_LOCKED"
                    : recorded.data?.some(
                          ({ verificationStatus }) =>
                            verificationStatus === "VERIFYING",
                        )
                      ? "evidenceBatchReceived"
                      : "noEvidenceToSubmit",
                )}
              />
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
        {!!options.length && !locked && (
          <SideSection title={t("supportingEvidence")}>
            <Space orientation="vertical" style={{ width: "100%" }}>
              {Array.from(
                {
                  length:
                    attachments.length +
                    Number(attachments.length + options.length < 16),
                },
                (_, index) => (
                  <EvidenceSlot
                    key={index}
                    item={{
                      key: "OTHER",
                      kind: "EVIDENCE",
                      side: side ?? "",
                      state: "BLOCKING",
                      subject: "OTHER",
                    }}
                    draft={attachments[index]}
                    enabled
                    showSide={false}
                    busy={submission.isPending}
                    focused={false}
                    label={t("chooseSupportingEvidence")}
                    onPick={(file) =>
                      setAttachments((files) => [...files, { file }])
                    }
                    onRemove={() =>
                      setAttachments((files) =>
                        files.filter((_, i) => i !== index),
                      )
                    }
                  />
                ),
              )}
            </Space>
          </SideSection>
        )}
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
        {options.length > 0 && !locked && (
          <SideSection>
            {preview && (
              <SideSection
                title={
                  <Space wrap>
                    {t("milestones:submit.preview.title")}{" "}
                    <DecisionTag decision={preview.decision} />
                  </Space>
                }
              >
                <KeyFigures
                  items={[
                    {
                      key: "penalty",
                      label: t("milestones:approve.proposal.penalty"),
                      value: (
                        <Money
                          value={preview.amounts.penaltyVnd}
                          context="full"
                        />
                      ),
                    },
                    {
                      key: "payable",
                      label: t("milestones:approve.proposal.payable"),
                      value: (
                        <Money
                          value={preview.amounts.payableVnd}
                          context="full"
                        />
                      ),
                    },
                  ]}
                />
                <p>{t(`domain:reason.${preview.reasonCode}`)}</p>
              </SideSection>
            )}
            <p className={styles.lockNote}>
              {t("milestones:workLite.evidence.lockNote")}
            </p>
            <div className={styles.actions}>
              <Button onClick={() => void navigate("/tasks")}>
                {t("milestones:submit.later")}
              </Button>
              <Button
                type="primary"
                disabled={ready.length !== options.length}
                loading={submission.isPending}
                onClick={() => {
                  setFeedback(undefined);
                  submission.mutate([
                    ...ready,
                    ...attachments.map((draft): [string, EvidenceDraft] => [
                      "OTHER",
                      draft,
                    ]),
                  ]);
                }}
              >
                {options.length > 1
                  ? t("milestones:submit.submit", { count: options.length })
                  : t("submitEvidence")}
              </Button>
            </div>
          </SideSection>
        )}
        {!mayReadApprovals && (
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
        )}
        <SideSection title={t("status.title")}>
          <Tag>{t(`status.${milestone.status}`)}</Tag>
        </SideSection>
        <AmountsPanel milestone={milestone} />
        <ConditionsPanel items={milestone.pending} />
      </SideCard>
    </ContractSideLayout>
  );
}

export default withPermission(EvidenceSubmissionPage, "contracts:read");
